"use client";

import { useEffect, useMemo, useState } from "react";
import type { ChangeEvent } from "react";
import axios from "axios";
import {
  ClipboardList,
  FileText,
  LayoutDashboard,
  Package,
  Printer,
  Settings,
  Users,
} from "lucide-react";

type PriceBreakdown = {
  material_cost: number;
  machine_cost: number;
  electricity_cost: number;
  total_cost: number;
  final_price: number;
  currency: string;
};

type InvoiceResponse = {
  order_id: number;
  total_amount: number;
  vat_amount: number;
  qr_code_base64: string;
  currency: string;
};

const defaultSeller = {
  name: "مصنع الطباعة ثلاثية الأبعاد",
  vat: "300123456700003",
};

export default function NewOrderPage() {
  const api = useMemo(() => {
    const baseURL = import.meta.env.VITE_SAUDI_ERP_API ?? "http://localhost:8000";
    return axios.create({ baseURL });
  }, []);

  const [form, setForm] = useState({
    weightGrams: "",
    printTimeHours: "",
    materialId: "",
    electricityRate: "",
    marginPercentage: "",
    customerId: "",
  });
  const [price, setPrice] = useState<PriceBreakdown | null>(null);
  const [priceLoading, setPriceLoading] = useState(false);
  const [priceError, setPriceError] = useState("");
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const [invoice, setInvoice] = useState<InvoiceResponse | null>(null);
  const [invoiceError, setInvoiceError] = useState("");

  useEffect(() => {
    const shouldCalculate =
      form.weightGrams &&
      form.printTimeHours &&
      form.materialId &&
      form.electricityRate &&
      form.marginPercentage;

    if (!shouldCalculate) {
      setPrice(null);
      return;
    }

    let cancelled = false;

    const fetchPrice = async () => {
      setPriceLoading(true);
      setPriceError("");
      try {
        const response = await api.post<PriceBreakdown>("/calculate-price", {
          weight_grams: Number(form.weightGrams),
          print_time_hours: Number(form.printTimeHours),
          material_id: Number(form.materialId),
          electricity_rate: Number(form.electricityRate),
          margin_percentage: Number(form.marginPercentage),
        });
        if (!cancelled) {
          setPrice(response.data);
        }
      } catch (error) {
        if (!cancelled) {
          setPriceError("تعذر احتساب السعر. تأكد من البيانات.");
          setPrice(null);
        }
      } finally {
        if (!cancelled) {
          setPriceLoading(false);
        }
      }
    };

    fetchPrice();

    return () => {
      cancelled = true;
    };
  }, [api, form]);

  const handleChange = (field: keyof typeof form) => (event: ChangeEvent<HTMLInputElement>) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
  };

  const handleInvoice = async () => {
    setInvoiceLoading(true);
    setInvoiceError("");
    try {
      const response = await api.post<InvoiceResponse>("/generate-invoice", {
        customer_id: Number(form.customerId || 1),
        seller_name: defaultSeller.name,
        seller_vat_number: defaultSeller.vat,
        status: "new",
        items: [
          {
            material_id: Number(form.materialId || 0),
            weight_consumed_grams: Number(form.weightGrams || 0),
            printing_hours: Number(form.printTimeHours || 0),
            calculated_cost: price?.total_cost ?? 0,
          },
        ],
      });
      setInvoice(response.data);
    } catch (error) {
      setInvoiceError("تعذر إصدار الفاتورة. تحقق من البيانات.");
    } finally {
      setInvoiceLoading(false);
    }
  };

  const qrImageUrl = invoice?.qr_code_base64
    ? `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(
        invoice.qr_code_base64
      )}`
    : "";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900" dir="rtl">
      <div className="flex min-h-screen">
        <aside className="w-72 bg-slate-900 text-white p-6 flex flex-col gap-8">
          <div className="flex items-center gap-3">
            <Printer className="h-8 w-8 text-emerald-400" />
            <div>
              <p className="text-lg font-semibold">منصة الطباعة ثلاثية الأبعاد</p>
              <p className="text-xs text-slate-400">لوحة التحكم</p>
            </div>
          </div>
          <nav className="space-y-4 text-sm">
            <button className="w-full flex items-center gap-3 rounded-lg bg-slate-800 px-4 py-3 text-right">
              <LayoutDashboard className="h-4 w-4 text-emerald-300" />
              لوحة البيانات
            </button>
            <button className="w-full flex items-center gap-3 rounded-lg px-4 py-3 text-right text-slate-200 hover:bg-slate-800">
              <ClipboardList className="h-4 w-4" />
              الطلبات الجديدة
            </button>
            <button className="w-full flex items-center gap-3 rounded-lg px-4 py-3 text-right text-slate-200 hover:bg-slate-800">
              <Users className="h-4 w-4" />
              العملاء
            </button>
            <button className="w-full flex items-center gap-3 rounded-lg px-4 py-3 text-right text-slate-200 hover:bg-slate-800">
              <Package className="h-4 w-4" />
              المواد الخام
            </button>
            <button className="w-full flex items-center gap-3 rounded-lg px-4 py-3 text-right text-slate-200 hover:bg-slate-800">
              <FileText className="h-4 w-4" />
              الفواتير
            </button>
            <button className="w-full flex items-center gap-3 rounded-lg px-4 py-3 text-right text-slate-200 hover:bg-slate-800">
              <Settings className="h-4 w-4" />
              الإعدادات
            </button>
          </nav>
        </aside>

        <main className="flex-1 p-10">
          <div className="max-w-4xl space-y-8">
            <header>
              <p className="text-sm text-slate-500">نموذج الطلب الجديد</p>
              <h1 className="text-3xl font-semibold">إنشاء طلب طباعة جديد</h1>
            </header>

            <section className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
              <h2 className="text-lg font-semibold mb-6">بيانات القطعة والعميل</h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <label className="flex flex-col gap-2 text-sm">
                  وزن القطعة (جرام)
                  <input
                    type="number"
                    value={form.weightGrams}
                    onChange={handleChange("weightGrams")}
                    className="rounded-lg border border-slate-200 px-4 py-2"
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm">
                  وقت الطباعة (ساعة)
                  <input
                    type="number"
                    value={form.printTimeHours}
                    onChange={handleChange("printTimeHours")}
                    className="rounded-lg border border-slate-200 px-4 py-2"
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm">
                  رقم المادة
                  <input
                    type="number"
                    value={form.materialId}
                    onChange={handleChange("materialId")}
                    className="rounded-lg border border-slate-200 px-4 py-2"
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm">
                  سعر الكهرباء (ر.س / ساعة)
                  <input
                    type="number"
                    value={form.electricityRate}
                    onChange={handleChange("electricityRate")}
                    className="rounded-lg border border-slate-200 px-4 py-2"
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm">
                  هامش الربح (%)
                  <input
                    type="number"
                    value={form.marginPercentage}
                    onChange={handleChange("marginPercentage")}
                    className="rounded-lg border border-slate-200 px-4 py-2"
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm">
                  رقم العميل
                  <input
                    type="number"
                    value={form.customerId}
                    onChange={handleChange("customerId")}
                    className="rounded-lg border border-slate-200 px-4 py-2"
                  />
                </label>
              </div>
            </section>

            <section className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
              <h2 className="text-lg font-semibold mb-4">تفاصيل التكلفة</h2>
              {priceLoading ? (
                <p className="text-sm text-slate-500">جاري احتساب السعر...</p>
              ) : priceError ? (
                <p className="text-sm text-red-500">{priceError}</p>
              ) : price ? (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-sm">
                  <div className="space-y-2">
                    <p>تكلفة المادة: {price.material_cost.toFixed(2)} ر.س</p>
                    <p>تكلفة الآلة: {price.machine_cost.toFixed(2)} ر.س</p>
                    <p>تكلفة الكهرباء: {price.electricity_cost.toFixed(2)} ر.س</p>
                  </div>
                  <div className="space-y-2">
                    <p>إجمالي التكلفة: {price.total_cost.toFixed(2)} ر.س</p>
                    <p className="text-lg font-semibold text-emerald-600">
                      السعر المقترح: {price.final_price.toFixed(2)} ر.س
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-slate-500">أدخل بيانات الطلب لعرض التكلفة.</p>
              )}
            </section>

            <section className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">إصدار الفاتورة</h2>
                <button
                  type="button"
                  onClick={handleInvoice}
                  disabled={invoiceLoading}
                  className="rounded-lg bg-emerald-600 px-6 py-2 text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {invoiceLoading ? "جاري الإصدار..." : "إصدار الفاتورة"}
                </button>
              </div>
              {invoiceError && <p className="text-sm text-red-500">{invoiceError}</p>}
              {invoice && (
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2 text-sm">
                  <div className="space-y-2">
                    <p>رقم الفاتورة: {invoice.order_id}</p>
                    <p>الإجمالي: {invoice.total_amount.toFixed(2)} ر.س</p>
                    <p>ضريبة القيمة المضافة (15%): {invoice.vat_amount.toFixed(2)} ر.س</p>
                  </div>
                  <div className="flex flex-col items-start gap-3">
                    <p className="text-slate-500">رمز الاستجابة السريعة (ZATCA)</p>
                    {qrImageUrl ? (
                      <img
                        src={qrImageUrl}
                        alt="ZATCA QR"
                        className="h-40 w-40 rounded-lg border border-slate-200"
                      />
                    ) : (
                      <p className="text-xs text-slate-400">سيظهر الرمز بعد إصدار الفاتورة.</p>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}
