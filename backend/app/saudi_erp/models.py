"""SQLAlchemy models for the Saudi 3D Printing ERP module."""
from datetime import datetime
from enum import Enum

from sqlalchemy import Column, DateTime, Enum as SqlEnum, ForeignKey, Integer, Numeric, String
from sqlalchemy.orm import relationship

from app.db.base import Base


class UserRole(str, Enum):
    ADMIN = "admin"
    EMPLOYEE = "employee"


class MaterialType(str, Enum):
    FILAMENT = "filament"
    RESIN = "resin"
    PART = "part"


class UnitType(str, Enum):
    ROLL = "roll"
    LITER = "liter"
    PIECE = "piece"


class User(Base):
    __tablename__ = "saudi_users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    role = Column(SqlEnum(UserRole, name="saudi_user_role"), nullable=False)
    password_hash = Column(String(255), nullable=False)


class Material(Base):
    __tablename__ = "saudi_materials"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    type = Column(SqlEnum(MaterialType, name="saudi_material_type"), nullable=False)
    unit_type = Column(SqlEnum(UnitType, name="saudi_unit_type"), nullable=False)
    total_weight_grams = Column(Numeric(12, 2), nullable=False)
    cost_per_unit = Column(Numeric(12, 2), nullable=False)
    current_stock_level = Column(Numeric(12, 2), nullable=False, default=0)

    order_items = relationship("OrderItem", back_populates="material")


class Customer(Base):
    __tablename__ = "saudi_customers"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    phone = Column(String(50), nullable=False)
    vat_number = Column(String(50), nullable=False)
    address = Column(String(500), nullable=False)

    orders = relationship("Order", back_populates="customer")


class Order(Base):
    __tablename__ = "saudi_orders"

    id = Column(Integer, primary_key=True, index=True)
    customer_id = Column(Integer, ForeignKey("saudi_customers.id"), nullable=False)
    total_amount = Column(Numeric(12, 2), nullable=False)
    vat_amount = Column(Numeric(12, 2), nullable=False)
    status = Column(String(50), nullable=False, default="new")
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    customer = relationship("Customer", back_populates="orders")
    items = relationship("OrderItem", back_populates="order", cascade="all, delete-orphan")


class OrderItem(Base):
    __tablename__ = "saudi_order_items"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("saudi_orders.id"), nullable=False)
    material_id = Column(Integer, ForeignKey("saudi_materials.id"), nullable=False)
    weight_consumed_grams = Column(Numeric(12, 2), nullable=False)
    printing_hours = Column(Numeric(12, 2), nullable=False)
    calculated_cost = Column(Numeric(12, 2), nullable=False)

    order = relationship("Order", back_populates="items")
    material = relationship("Material", back_populates="order_items")
