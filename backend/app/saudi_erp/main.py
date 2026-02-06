"""FastAPI app for Saudi 3D Printing ERP pricing and invoicing."""
from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
import base64

from fastapi import Depends, FastAPI, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from typing import Generator

from app.db.base import Base
from app.db.session import SessionLocal, engine
from app.saudi_erp.models import Customer, Material, Order, OrderItem


HOURLY_DEPRECIATION_SAR = Decimal("12.50")
VAT_RATE = Decimal("0.15")


def create_tables() -> None:
    Base.metadata.create_all(bind=engine)


app = FastAPI(title="Saudi 3D Printing ERP")


@app.on_event("startup")
def on_startup() -> None:
    create_tables()


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def to_decimal(value: Decimal | float | int) -> Decimal:
    return Decimal(str(value))


def sar(amount: Decimal) -> Decimal:
    return amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


class CalculatePriceRequest(BaseModel):
    weight_grams: Decimal = Field(..., gt=0)
    print_time_hours: Decimal = Field(..., ge=0)
    material_id: int = Field(..., gt=0)
    electricity_rate: Decimal = Field(..., ge=0)
    margin_percentage: Decimal = Field(..., ge=0)


class CalculatePriceResponse(BaseModel):
    material_cost: Decimal
    machine_cost: Decimal
    electricity_cost: Decimal
    total_cost: Decimal
    final_price: Decimal
    currency: str


class OrderItemInput(BaseModel):
    material_id: int = Field(..., gt=0)
    weight_consumed_grams: Decimal = Field(..., gt=0)
    printing_hours: Decimal = Field(..., ge=0)
    calculated_cost: Decimal = Field(..., ge=0)


class GenerateInvoiceRequest(BaseModel):
    customer_id: int = Field(..., gt=0)
    seller_name: str
    seller_vat_number: str
    status: str = "new"
    timestamp: datetime | None = None
    items: list[OrderItemInput]


class GenerateInvoiceResponse(BaseModel):
    order_id: int
    total_amount: Decimal
    vat_amount: Decimal
    qr_code_base64: str
    currency: str


def tlv_encode(tag: int, value: str) -> bytes:
    value_bytes = value.encode("utf-8")
    return bytes([tag, len(value_bytes)]) + value_bytes


def generate_zatca_qr_code(
    seller_name: str,
    vat_number: str,
    timestamp: datetime,
    invoice_total: Decimal,
    vat_total: Decimal,
) -> str:
    tlv_bytes = b"".join(
        [
            tlv_encode(1, seller_name),
            tlv_encode(2, vat_number),
            tlv_encode(3, timestamp.isoformat()),
            tlv_encode(4, f"{sar(invoice_total):.2f}"),
            tlv_encode(5, f"{sar(vat_total):.2f}"),
        ]
    )
    return base64.b64encode(tlv_bytes).decode("utf-8")


@app.post("/calculate-price", response_model=CalculatePriceResponse)
def calculate_price(payload: CalculatePriceRequest, db: Session = Depends(get_db)) -> CalculatePriceResponse:
    material = db.query(Material).filter(Material.id == payload.material_id).first()
    if not material:
        raise HTTPException(status_code=404, detail="Material not found")

    total_weight_grams = to_decimal(material.total_weight_grams)
    if total_weight_grams <= 0:
        raise HTTPException(status_code=400, detail="Material weight must be greater than zero")

    cost_per_unit = to_decimal(material.cost_per_unit)
    cost_per_gram = cost_per_unit / total_weight_grams

    material_cost = to_decimal(payload.weight_grams) * cost_per_gram
    machine_cost = to_decimal(payload.print_time_hours) * HOURLY_DEPRECIATION_SAR
    electricity_cost = to_decimal(payload.print_time_hours) * to_decimal(payload.electricity_rate)
    total_cost = material_cost + machine_cost + electricity_cost
    final_price = total_cost * (Decimal("1") + (to_decimal(payload.margin_percentage) / Decimal("100")))

    return CalculatePriceResponse(
        material_cost=sar(material_cost),
        machine_cost=sar(machine_cost),
        electricity_cost=sar(electricity_cost),
        total_cost=sar(total_cost),
        final_price=sar(final_price),
        currency="SAR",
    )


@app.post("/generate-invoice", response_model=GenerateInvoiceResponse)
def generate_invoice(payload: GenerateInvoiceRequest, db: Session = Depends(get_db)) -> GenerateInvoiceResponse:
    customer = db.query(Customer).filter(Customer.id == payload.customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")

    if not payload.items:
        raise HTTPException(status_code=400, detail="Order must include at least one item")

    for item in payload.items:
        material = db.query(Material).filter(Material.id == item.material_id).first()
        if not material:
            raise HTTPException(status_code=404, detail=f"Material {item.material_id} not found")

    total_amount = sum((to_decimal(item.calculated_cost) for item in payload.items), Decimal("0"))
    vat_amount = total_amount * VAT_RATE

    order = Order(
        customer_id=payload.customer_id,
        total_amount=sar(total_amount),
        vat_amount=sar(vat_amount),
        status=payload.status,
    )
    db.add(order)
    db.flush()

    order_items = [
        OrderItem(
            order_id=order.id,
            material_id=item.material_id,
            weight_consumed_grams=sar(to_decimal(item.weight_consumed_grams)),
            printing_hours=sar(to_decimal(item.printing_hours)),
            calculated_cost=sar(to_decimal(item.calculated_cost)),
        )
        for item in payload.items
    ]
    db.add_all(order_items)
    db.commit()
    db.refresh(order)

    invoice_timestamp = payload.timestamp or datetime.utcnow()
    qr_code_base64 = generate_zatca_qr_code(
        seller_name=payload.seller_name,
        vat_number=payload.seller_vat_number,
        timestamp=invoice_timestamp,
        invoice_total=order.total_amount,
        vat_total=order.vat_amount,
    )

    return GenerateInvoiceResponse(
        order_id=order.id,
        total_amount=order.total_amount,
        vat_amount=order.vat_amount,
        qr_code_base64=qr_code_base64,
        currency="SAR",
    )
