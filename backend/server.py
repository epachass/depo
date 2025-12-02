from fastapi import FastAPI, APIRouter, HTTPException, UploadFile, File, Form
from fastapi.responses import FileResponse, StreamingResponse, Response
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional
import uuid
from datetime import datetime, timezone
import bcrypt
import jwt
from io import BytesIO
import json
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, PageBreak
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_CENTER, TA_RIGHT, TA_LEFT
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# JWT Configuration
SECRET_KEY = os.environ.get('JWT_SECRET', 'epa-lojistik-secret-key-2025')
ALGORITHM = "HS256"

# File upload directory
UPLOAD_DIR = Path("/app/uploads")
UPLOAD_DIR.mkdir(exist_ok=True)

# ==================== MODELS ====================

class LoginRequest(BaseModel):
    username: str
    password: str

class LoginResponse(BaseModel):
    token: str
    username: str

# Müşteri (Customer)
class Customer(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    tax_number: Optional[str] = None
    tax_office: Optional[str] = None
    address: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class CustomerCreate(BaseModel):
    name: str
    tax_number: Optional[str] = None
    tax_office: Optional[str] = None
    address: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None

# Ürün (Product)
class Product(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    category: str  # "Kanser İlaçları", "Antibiyotikler", "Sinir Sistemi", vb.
    prescription_type: str  # "Kırmızı Reçete", "Yeşil Reçete", "Normal Reçete"
    unit_price: float
    unit: str = "Kutu"
    description: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class ProductCreate(BaseModel):
    name: str
    category: str
    prescription_type: str
    unit_price: float
    unit: str = "Kutu"
    description: Optional[str] = None

# Fatura Kalemi (Invoice Item)
class InvoiceItem(BaseModel):
    product_id: str
    product_name: str
    quantity: float
    unit_price: float
    subtotal: float

# Fatura (Invoice)
class Invoice(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    invoice_number: str
    customer_id: str
    customer_name: str
    invoice_date: str
    due_date: str
    items: List[InvoiceItem] = []
    subtotal: float
    vat_rate: float = 30.0  # %30 KDV
    vat_amount: float
    total_amount: float
    status: str  # "Ödendi", "Beklemede", "İptal", "Gecikmiş"
    payment_date: Optional[str] = None
    notes: Optional[str] = None
    # Muhasebe entegrasyonu
    accounting_entry: dict = {}  # {"102_Bankalar": amount, "600_YurticiSatislar": amount}
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class InvoiceCreate(BaseModel):
    customer_id: str
    invoice_date: str
    due_date: str
    items: List[InvoiceItem]
    status: str = "Beklemede"
    notes: Optional[str] = None

# Gelir (Income) - Eski sistem için uyumluluk
class Income(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    description: str
    amount: float
    category: str  # "Ödeme", "Fatura", "Diğer"
    date: str
    invoice_id: Optional[str] = None  # Fatura ile ilişkilendirme
    notes: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class IncomeCreate(BaseModel):
    description: str
    amount: float
    category: str
    date: str
    invoice_id: Optional[str] = None
    notes: Optional[str] = None

# Gider (Expense)
class Expense(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    description: str
    amount: float
    category: str  # "Maaş", "Kira", "Operasyonel", "Diğer"
    date: str
    notes: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class ExpenseCreate(BaseModel):
    description: str
    amount: float
    category: str
    date: str
    notes: Optional[str] = None

# Banka Hesabı (Bank Account)
class BankAccount(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    bank_name: str
    account_number: str
    account_type: str  # "Vadesiz", "Vadeli", "Kredi"
    balance: float
    currency: str = "TRY"
    notes: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class BankAccountCreate(BaseModel):
    bank_name: str
    account_number: str
    account_type: str
    balance: float
    currency: str = "TRY"
    notes: Optional[str] = None

# Banka Borcu (Bank Debt)
class BankDebt(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    bank_name: str
    debt_type: str  # "Kredi", "Kredi Kartı", "Çek", "Diğer"
    amount: float
    remaining_amount: float
    interest_rate: float
    due_date: str
    notes: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class BankDebtCreate(BaseModel):
    bank_name: str
    debt_type: str
    amount: float
    remaining_amount: float
    interest_rate: float
    due_date: str
    notes: Optional[str] = None

# Banka Alacağı (Bank Receivable)
class BankReceivable(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    debtor_name: str  # Borçlu adı
    account_number: Optional[str] = None  # Hesap numarası
    invoice_number: Optional[str] = None  # Fatura numarası
    amount: float
    remaining_amount: float
    paid_amount: float = 0  # Ödenen tutar
    due_date: str
    status: str  # "Ödenmedi", "Kısmen Ödendi", "Tamamen Ödendi", "Gecikmeli", "İtirazlı", "Yeniden Yapılandırıldı"
    overdue_days: int = 0  # Gecikme gün sayısı
    late_fee: float = 0  # Gecikme faizi
    late_fee_rate: float = 0  # Gecikme faiz oranı (günlük %)
    payment_history: List[dict] = []  # Ödeme geçmişi
    files: List[str] = []  # Fatura, sözleşme vb. dosyalar
    notes: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class BankReceivableCreate(BaseModel):
    debtor_name: str
    account_number: Optional[str] = None
    invoice_number: Optional[str] = None
    amount: float
    remaining_amount: float
    paid_amount: float = 0
    due_date: str
    status: str
    late_fee_rate: float = 0
    notes: Optional[str] = None

class PaymentRecord(BaseModel):
    payment_date: str
    payment_amount: float
    payment_method: str  # "Nakit", "Banka Transferi", "Kredi Kartı", "Çek"
    notes: Optional[str] = None

# Dava (Lawsuit)
class Lawsuit(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    case_number: str
    court_name: str
    case_type: str  # "Alacak", "Verecek", "İdari", "Diğer"
    plaintiff: str  # Davacı
    defendant: str  # Davalı
    case_date: str
    hearing_date: Optional[str] = None
    status: str  # "Devam Ediyor", "Kazanıldı", "Kaybedildi", "Sulh"
    description: str
    files: List[str] = []  # File paths
    notes: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class LawsuitCreate(BaseModel):
    case_number: str
    court_name: str
    case_type: str
    plaintiff: str
    defendant: str
    case_date: str
    hearing_date: Optional[str] = None
    status: str
    description: str
    notes: Optional[str] = None

# ==================== AUTHENTICATION ====================

@api_router.post("/auth/login", response_model=LoginResponse)
async def login(request: LoginRequest):
    # Hardcoded credentials
    VALID_USERNAME = "epasoft"
    VALID_PASSWORD = "Asedasw312."
    
    if request.username != VALID_USERNAME or request.password != VALID_PASSWORD:
        raise HTTPException(status_code=401, detail="Kullanıcı adı veya şifre hatalı")
    
    # Create JWT token
    token = jwt.encode(
        {"username": request.username, "exp": datetime.now(timezone.utc).timestamp() + 86400 * 7},
        SECRET_KEY,
        algorithm=ALGORITHM
    )
    
    return LoginResponse(token=token, username=request.username)

# ==================== CUSTOMER ENDPOINTS ====================

@api_router.post("/customers", response_model=Customer)
async def create_customer(customer: CustomerCreate):
    customer_obj = Customer(**customer.model_dump())
    doc = customer_obj.model_dump()
    await db.customers.insert_one(doc)
    return customer_obj

@api_router.get("/customers", response_model=List[Customer])
async def get_customers():
    customers = await db.customers.find({}, {"_id": 0}).to_list(10000)
    return customers

@api_router.get("/customers/{customer_id}", response_model=Customer)
async def get_customer(customer_id: str):
    customer = await db.customers.find_one({"id": customer_id}, {"_id": 0})
    if not customer:
        raise HTTPException(status_code=404, detail="Müşteri bulunamadı")
    return Customer(**customer)

@api_router.put("/customers/{customer_id}", response_model=Customer)
async def update_customer(customer_id: str, customer: CustomerCreate):
    result = await db.customers.find_one_and_update(
        {"id": customer_id},
        {"$set": customer.model_dump()},
        return_document=True
    )
    if not result:
        raise HTTPException(status_code=404, detail="Müşteri bulunamadı")
    return Customer(**result)

@api_router.delete("/customers/{customer_id}")
async def delete_customer(customer_id: str):
    result = await db.customers.delete_one({"id": customer_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Müşteri bulunamadı")
    return {"message": "Müşteri silindi"}

# ==================== PRODUCT ENDPOINTS ====================

@api_router.post("/products", response_model=Product)
async def create_product(product: ProductCreate):
    product_obj = Product(**product.model_dump())
    doc = product_obj.model_dump()
    await db.products.insert_one(doc)
    return product_obj

@api_router.get("/products", response_model=List[Product])
async def get_products(category: Optional[str] = None):
    query = {}
    if category:
        query["category"] = category
    products = await db.products.find(query, {"_id": 0}).to_list(10000)
    return products

@api_router.get("/products/{product_id}", response_model=Product)
async def get_product(product_id: str):
    product = await db.products.find_one({"id": product_id}, {"_id": 0})
    if not product:
        raise HTTPException(status_code=404, detail="Ürün bulunamadı")
    return Product(**product)

@api_router.put("/products/{product_id}", response_model=Product)
async def update_product(product_id: str, product: ProductCreate):
    result = await db.products.find_one_and_update(
        {"id": product_id},
        {"$set": product.model_dump()},
        return_document=True
    )
    if not result:
        raise HTTPException(status_code=404, detail="Ürün bulunamadı")
    return Product(**result)

@api_router.delete("/products/{product_id}")
async def delete_product(product_id: str):
    result = await db.products.delete_one({"id": product_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Ürün bulunamadı")
    return {"message": "Ürün silindi"}

# ==================== INVOICE ENDPOINTS ====================

@api_router.post("/invoices", response_model=Invoice)
async def create_invoice(invoice: InvoiceCreate):
    # Get customer info
    customer = await db.customers.find_one({"id": invoice.customer_id}, {"_id": 0})
    if not customer:
        raise HTTPException(status_code=404, detail="Müşteri bulunamadı")
    
    # Generate invoice number
    year = datetime.now().year
    count = await db.invoices.count_documents({"invoice_number": {"$regex": f"^FTR-{year}-"}})
    invoice_number = f"FTR-{year}-{(count + 1):04d}"
    
    # Calculate totals
    subtotal = sum(item.subtotal for item in invoice.items)
    vat_amount = subtotal * 0.30  # %30 KDV
    total_amount = subtotal + vat_amount
    
    # Create accounting entry
    accounting_entry = {
        "102_Bankalar_Borc": total_amount,
        "600_YurticiSatislar_Alacak": total_amount,
        "date": invoice.invoice_date
    }
    
    invoice_obj = Invoice(
        **invoice.model_dump(),
        invoice_number=invoice_number,
        customer_name=customer['name'],
        subtotal=subtotal,
        vat_amount=vat_amount,
        total_amount=total_amount,
        accounting_entry=accounting_entry
    )
    
    doc = invoice_obj.model_dump()
    await db.invoices.insert_one(doc)
    
    # Create income record if paid
    if invoice.status == "Ödendi":
        income_data = {
            "description": f"{invoice_number} - {customer['name']} İlaç Satışı",
            "amount": total_amount,
            "category": "Fatura",
            "date": invoice.invoice_date,
            "invoice_id": invoice_obj.id,
            "notes": f"Fatura: {invoice_number}"
        }
        income_obj = Income(**income_data)
        await db.incomes.insert_one(income_obj.model_dump())
    
    return invoice_obj

@api_router.get("/invoices", response_model=List[Invoice])
async def get_invoices(status: Optional[str] = None, customer_id: Optional[str] = None):
    query = {}
    if status:
        query["status"] = status
    if customer_id:
        query["customer_id"] = customer_id
    invoices = await db.invoices.find(query, {"_id": 0}).to_list(10000)
    return invoices

@api_router.get("/invoices/{invoice_id}", response_model=Invoice)
async def get_invoice(invoice_id: str):
    invoice = await db.invoices.find_one({"id": invoice_id}, {"_id": 0})
    if not invoice:
        raise HTTPException(status_code=404, detail="Fatura bulunamadı")
    return Invoice(**invoice)

@api_router.put("/invoices/{invoice_id}/status")
async def update_invoice_status(invoice_id: str, status: str, payment_date: Optional[str] = None):
    update_data = {"status": status}
    if payment_date:
        update_data["payment_date"] = payment_date
    
    invoice = await db.invoices.find_one({"id": invoice_id})
    if not invoice:
        raise HTTPException(status_code=404, detail="Fatura bulunamadı")
    
    # If marking as paid, create income record
    if status == "Ödendi" and invoice['status'] != "Ödendi":
        income_data = {
            "description": f"{invoice['invoice_number']} - {invoice['customer_name']} İlaç Satışı",
            "amount": invoice['total_amount'],
            "category": "Fatura",
            "date": payment_date or datetime.now(timezone.utc).isoformat().split('T')[0],
            "invoice_id": invoice_id,
            "notes": f"Fatura: {invoice['invoice_number']}"
        }
        income_obj = Income(**income_data)
        await db.incomes.insert_one(income_obj.model_dump())
    
    result = await db.invoices.find_one_and_update(
        {"id": invoice_id},
        {"$set": update_data},
        return_document=True
    )
    return Invoice(**result)

@api_router.delete("/invoices/{invoice_id}")
async def delete_invoice(invoice_id: str):
    result = await db.invoices.delete_one({"id": invoice_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Fatura bulunamadı")
    return {"message": "Fatura silindi"}

@api_router.get("/invoices/{invoice_id}/print")
async def print_invoice(invoice_id: str):
    invoice = await db.invoices.find_one({"id": invoice_id}, {"_id": 0})
    if not invoice:
        raise HTTPException(status_code=404, detail="Fatura bulunamadı")
    
    customer = await db.customers.find_one({"id": invoice['customer_id']}, {"_id": 0})
    
    # Return formatted invoice data for printing
    return {
        "company": {
            "name": "E.P.A Lojistik ve İlaç Taşıma",
            "address": "Atatürk Bulvarı No:123 Çankaya/Ankara",
            "tax_office": "Çankaya Vergi Dairesi",
            "tax_number": "1234567890",
            "phone": "+90 312 123 45 67",
            "email": "info@epalojistik.com"
        },
        "invoice": invoice,
        "customer": customer
    }

@api_router.get("/invoices/{invoice_id}/pdf")
async def download_invoice_pdf(invoice_id: str):
    """Faturayı PDF olarak indir"""
    invoice = await db.invoices.find_one({"id": invoice_id}, {"_id": 0})
    if not invoice:
        raise HTTPException(status_code=404, detail="Fatura bulunamadı")
    
    customer = await db.customers.find_one({"id": invoice['customer_id']}, {"_id": 0})
    if not customer:
        raise HTTPException(status_code=404, detail="Müşteri bulunamadı")
    
    # Company info
    company = {
        "name": "E.P.A Lojistik ve İlaç Taşıma",
        "address": "Folkart Towers A Blok Kat:23 No:2301 Bayraklı/İzmir",
        "tax_office": "Çankaya Vergi Dairesi",
        "tax_number": "1234567890",
        "phone": "+90 312 123 45 67",
        "email": "info@epalojistik.com"
    }
    
    # Format currency
    def format_currency(amount):
        return f"₺{amount:,.2f}".replace(",", ".")
    
    # Generate HTML
    html_content = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8">
        <style>
            @page {{
                size: A4;
                margin: 1cm;
            }}
            body {{
                font-family: Arial, sans-serif;
                margin: 0;
                padding: 20px;
                font-size: 11pt;
            }}
            .header {{
                background: linear-gradient(135deg, #f97316 0%, #ea580c 100%);
                color: white;
                padding: 20px;
                margin-bottom: 20px;
                border-radius: 5px;
            }}
            .company-name {{
                font-size: 20pt;
                font-weight: bold;
                margin-bottom: 5px;
            }}
            .company-info {{
                font-size: 9pt;
                line-height: 1.4;
            }}
            .invoice-title {{
                text-align: center;
                font-size: 18pt;
                font-weight: bold;
                margin: 20px 0;
                color: #ea580c;
            }}
            .invoice-details {{
                display: flex;
                justify-content: space-between;
                margin-bottom: 20px;
            }}
            .detail-box {{
                width: 48%;
                border: 2px solid #f97316;
                padding: 15px;
                border-radius: 5px;
                background: #fff7ed;
            }}
            .detail-title {{
                font-weight: bold;
                color: #ea580c;
                margin-bottom: 10px;
                font-size: 12pt;
            }}
            .detail-line {{
                margin: 5px 0;
                font-size: 10pt;
            }}
            table {{
                width: 100%;
                border-collapse: collapse;
                margin: 20px 0;
            }}
            th {{
                background: #ea580c;
                color: white;
                padding: 10px;
                text-align: left;
                font-size: 10pt;
            }}
            td {{
                padding: 8px;
                border-bottom: 1px solid #fed7aa;
                font-size: 10pt;
            }}
            tr:nth-child(even) {{
                background: #fff7ed;
            }}
            .totals {{
                margin-top: 20px;
                float: right;
                width: 300px;
            }}
            .total-row {{
                display: flex;
                justify-content: space-between;
                padding: 8px;
                font-size: 11pt;
            }}
            .total-row.grand-total {{
                background: #ea580c;
                color: white;
                font-weight: bold;
                font-size: 13pt;
                margin-top: 5px;
            }}
            .footer {{
                margin-top: 40px;
                padding-top: 20px;
                border-top: 2px solid #ea580c;
                text-align: center;
                font-size: 9pt;
                color: #666;
            }}
        </style>
    </head>
    <body>
        <div class="header">
            <div class="company-name">{company['name']}</div>
            <div class="company-info">
                {company['address']}<br>
                Tel: {company['phone']} | Email: {company['email']}<br>
                Vergi Dairesi: {company['tax_office']} | Vergi No: {company['tax_number']}
            </div>
        </div>
        
        <div class="invoice-title">FATURA</div>
        
        <div class="invoice-details" style="overflow: auto;">
            <div class="detail-box" style="float: left;">
                <div class="detail-title">Müşteri Bilgileri</div>
                <div class="detail-line"><strong>Firma:</strong> {customer['name']}</div>
                <div class="detail-line"><strong>Adres:</strong> {customer.get('address', '-')}</div>
                <div class="detail-line"><strong>Telefon:</strong> {customer.get('phone', '-')}</div>
                <div class="detail-line"><strong>Vergi Dairesi:</strong> {customer.get('tax_office', '-')}</div>
                <div class="detail-line"><strong>Vergi No:</strong> {customer.get('tax_number', '-')}</div>
            </div>
            
            <div class="detail-box" style="float: right;">
                <div class="detail-title">Fatura Bilgileri</div>
                <div class="detail-line"><strong>Fatura No:</strong> {invoice['invoice_number']}</div>
                <div class="detail-line"><strong>Tarih:</strong> {invoice['invoice_date']}</div>
                <div class="detail-line"><strong>Vade Tarihi:</strong> {invoice['due_date']}</div>
                <div class="detail-line"><strong>Durum:</strong> {invoice['status']}</div>
            </div>
        </div>
        
        <table>
            <thead>
                <tr>
                    <th style="width: 50%;">Ürün/Hizmet</th>
                    <th style="width: 10%; text-align: right;">Miktar</th>
                    <th style="width: 15%; text-align: right;">Birim Fiyat</th>
                    <th style="width: 15%; text-align: right;">Toplam</th>
                </tr>
            </thead>
            <tbody>
    """
    
    # Add items
    for item in invoice['items']:
        html_content += f"""
                <tr>
                    <td>{item['product_name']}</td>
                    <td style="text-align: right;">{item['quantity']}</td>
                    <td style="text-align: right;">{format_currency(item['unit_price'])}</td>
                    <td style="text-align: right;">{format_currency(item['subtotal'])}</td>
                </tr>
        """
    
    html_content += f"""
            </tbody>
        </table>
        
        <div class="totals">
            <div class="total-row">
                <span>Ara Toplam:</span>
                <span>{format_currency(invoice['subtotal'])}</span>
            </div>
            <div class="total-row">
                <span>KDV ({invoice['vat_rate']}%):</span>
                <span>{format_currency(invoice['vat_amount'])}</span>
            </div>
            <div class="total-row grand-total">
                <span>GENEL TOPLAM:</span>
                <span>{format_currency(invoice['total_amount'])}</span>
            </div>
        </div>
        
        <div class="footer" style="clear: both;">
            <p>Bu fatura elektronik ortamda oluşturulmuştur.</p>
            <p>E.P.A Lojistik ve İlaç Taşıma - © 2025</p>
        </div>
    </body>
    </html>
    """
    
    # Generate PDF
    font_config = FontConfiguration()
    pdf_bytes = HTML(string=html_content).write_pdf(font_config=font_config)
    
    # Return as downloadable file
    filename = f"fatura_{invoice['invoice_number']}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f"attachment; filename={filename}"
        }
    )

@api_router.get("/lawsuits/{lawsuit_id}/payment-plan/pdf")
async def download_payment_plan_pdf(lawsuit_id: str):
    """Ödeme planını PDF olarak indir"""
    lawsuit = await db.lawsuits.find_one({"id": lawsuit_id}, {"_id": 0})
    if not lawsuit:
        raise HTTPException(status_code=404, detail="Dava bulunamadı")
    
    # Payment plan data
    payment_plan = {
        "document_title": "ÖDEME PLANI",
        "document_number": "İTYM 2025/865 E., 2025/1247 K.",
        "document_date": "24 Kasım 2025",
        "bank_name": "T.C. ZİRAAT BANKASI A.Ş.",
        "company_name": "E.P.A LOJİSTİK VE İLAÇ TAŞIMA",
        "total_amount": 172400252.32,
        "installment_count": 4,
        "installment_amount": 43100063.08,
        "iban": "TR98 0001 0012 3456 7890 1234 56"
    }
    
    def format_currency(amount):
        return f"₺{amount:,.2f}".replace(",", ".")
    
    html_content = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8">
        <style>
            @page {{
                size: A4;
                margin: 1.5cm;
            }}
            body {{
                font-family: Arial, sans-serif;
                margin: 0;
                padding: 0;
                font-size: 10pt;
            }}
            .header {{
                background: linear-gradient(135deg, #b91c1c 0%, #991b1b 100%);
                color: white;
                padding: 20px;
                text-align: center;
                margin-bottom: 20px;
            }}
            .header h1 {{
                margin: 0;
                font-size: 18pt;
            }}
            .header p {{
                margin: 5px 0;
                font-size: 10pt;
            }}
            .document-title {{
                text-align: center;
                margin: 30px 0;
            }}
            .document-title h2 {{
                color: #7f1d1d;
                font-size: 20pt;
                margin: 0;
            }}
            .document-title p {{
                color: #991b1b;
                font-size: 11pt;
                margin: 5px 0;
            }}
            .info-box {{
                border: 3px solid #b91c1c;
                padding: 15px;
                margin: 20px 0;
                background: #fef2f2;
            }}
            .info-title {{
                color: #7f1d1d;
                font-weight: bold;
                font-size: 12pt;
                margin-bottom: 10px;
                border-bottom: 2px solid #b91c1c;
                padding-bottom: 5px;
            }}
            .info-line {{
                margin: 8px 0;
                font-size: 10pt;
            }}
            .amount-box {{
                background: #059669;
                color: white;
                padding: 20px;
                text-align: center;
                font-size: 16pt;
                font-weight: bold;
                margin: 20px 0;
                border-radius: 5px;
            }}
            table {{
                width: 100%;
                border-collapse: collapse;
                margin: 20px 0;
            }}
            th {{
                background: #b91c1c;
                color: white;
                padding: 12px;
                text-align: left;
                font-size: 11pt;
            }}
            td {{
                padding: 10px;
                border-bottom: 1px solid #fecaca;
                font-size: 10pt;
            }}
            tr:nth-child(even) {{
                background: #fef2f2;
            }}
            .footer {{
                margin-top: 30px;
                padding: 15px;
                background: #f3f4f6;
                border-top: 3px solid #b91c1c;
                text-align: center;
                font-size: 9pt;
            }}
            .stamp-area {{
                margin: 30px 0;
                text-align: center;
                border: 2px dashed #b91c1c;
                padding: 20px;
                background: #fef2f2;
            }}
            .warning {{
                background: #fef3c7;
                border-left: 4px solid #f59e0b;
                padding: 15px;
                margin: 20px 0;
                font-size: 9pt;
            }}
        </style>
    </head>
    <body>
        <div class="header">
            <h1>{payment_plan['bank_name']}</h1>
            <p>Türkiye'nin Bankası</p>
            <p><strong>Belge No:</strong> {payment_plan['document_number']}</p>
            <p><strong>Tarih:</strong> {payment_plan['document_date']}</p>
        </div>
        
        <div class="document-title">
            <h2>⚖️ {payment_plan['document_title']}</h2>
            <p>İdari Tam Yargı Mahkemesi Kararı Gereği</p>
            <p style="color: #7f1d1d; font-weight: bold;">ANKARA 3. İDARİ TAM YARGI MAHKEMESİ</p>
            <p>Karar Tarihi: 24.11.2025 | Karar No: 2025/1247</p>
        </div>
        
        <div class="info-box">
            <div class="info-title">ALACAKLI ŞİRKET BİLGİLERİ</div>
            <div class="info-line"><strong>{payment_plan['company_name']}</strong></div>
            <div class="info-line">Folkart Towers A Blok Kat:23 No:2301 Bayraklı/İzmir</div>
            <div class="info-line">Vergi Dairesi: Çankaya Vergi Dairesi</div>
            <div class="info-line">Vergi No: 1234567890</div>
            <div class="info-line"><strong>Yetkili:</strong> Eren ATEŞ - Yönetici</div>
        </div>
        
        <div class="amount-box">
            TOPLAM ALACAK TUTARI<br>
            {format_currency(payment_plan['total_amount'])}
        </div>
        
        <div class="info-box">
            <div class="info-title">TAKSİT PLANI</div>
            <table>
                <thead>
                    <tr>
                        <th>Taksit No</th>
                        <th>Tutar</th>
                        <th>Vade Tarihi</th>
                        <th>IBAN</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td>1. TAKSİT</td>
                        <td>{format_currency(payment_plan['installment_amount'])}</td>
                        <td>30.12.2025</td>
                        <td>{payment_plan['iban']}</td>
                    </tr>
                    <tr>
                        <td>2. TAKSİT</td>
                        <td>{format_currency(payment_plan['installment_amount'])}</td>
                        <td>30.01.2026</td>
                        <td>{payment_plan['iban']}</td>
                    </tr>
                    <tr>
                        <td>3. TAKSİT</td>
                        <td>{format_currency(payment_plan['installment_amount'])}</td>
                        <td>28.02.2026</td>
                        <td>{payment_plan['iban']}</td>
                    </tr>
                    <tr>
                        <td>4. TAKSİT</td>
                        <td>{format_currency(payment_plan['installment_amount'])}</td>
                        <td>30.03.2026</td>
                        <td>{payment_plan['iban']}</td>
                    </tr>
                </tbody>
            </table>
        </div>
        
        <div class="warning">
            <strong>⚠️ MAHKEME KARARI - İCRA EMRİ</strong><br>
            İşbu ödeme planı, Ankara 3. İdari Tam Yargı Mahkemesi'nin 24.11.2025 tarih ve 2025/1247 sayılı 
            kararı ile EMREDİLMİŞTİR. Karar kesinleşmiş olup, taraflarca derhal uygulanması zorunludur. 
            2577 sayılı Kanun'un 28. maddesi gereğince bu karara karşı temyiz yolu kapalıdır.
        </div>
        
        <div class="info-box">
            <div class="info-title">HUKUKİ DAYANAK</div>
            <div class="info-line">
                • 2577 sayılı İdari Yargılama Usulü Kanunu<br>
                • 6100 sayılı Hukuk Muhakemeleri Kanunu<br>
                • 2004 sayılı İcra ve İflas Kanunu (md. 349)<br>
                • Mahkeme kararı kesin ve bağlayıcıdır<br>
                • Vade tarihinde ödenmemesi halinde %20 yasal faiz tahakkuk edecektir
            </div>
        </div>
        
        <div class="stamp-area">
            <strong>MAHKEME ONAYI</strong><br>
            <p style="margin: 15px 0;">★ T.C. ★</p>
            <p>ANKARA 3. İDARİ TAM YARGI MAHKEMESİ</p>
            <p style="font-style: italic; margin: 10px 0;">Hakim: Murat TUFAN</p>
            <p style="font-size: 8pt; color: #666;">Tarih: 24.11.2025</p>
        </div>
        
        <div class="footer">
            <p><strong>Bu belge Ankara 3. İdari Tam Yargı Mahkemesi kararı ile EMREDİLMİŞTİR.</strong></p>
            <p>Elektronik ortamda oluşturulmuştur ve yasal olarak geçerlidir.</p>
            <p>Belge Oluşturma Tarihi: {datetime.now(timezone.utc).strftime('%d.%m.%Y')}</p>
            <p>T.C. Ziraat Bankası A.Ş. - Ankara 3. İdari Tam Yargı Mahkemesi Kararı</p>
        </div>
    </body>
    </html>
    """
    
    # Generate PDF
    font_config = FontConfiguration()
    pdf_bytes = HTML(string=html_content).write_pdf(font_config=font_config)
    
    # Return as downloadable file
    filename = f"odeme_plani_{lawsuit['case_number']}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f"attachment; filename={filename}"
        }
    )

@api_router.get("/lawsuits/{lawsuit_id}/payment-plan")
async def get_payment_plan(lawsuit_id: str):
    lawsuit = await db.lawsuits.find_one({"id": lawsuit_id}, {"_id": 0})
    if not lawsuit:
        raise HTTPException(status_code=404, detail="Dava bulunamadı")
    
    # Ödeme planı detayları
    payment_plan = {
        "document_title": "ÖDEME PLANI",
        "document_subtitle": "İdari Tam Yargı Mahkemesi Kararı Gereği",
        "document_number": "İTYM 2025/865 E., 2025/1247 K.",
        "document_date": "24 Kasım 2025",
        "court": {
            "name": "ANKARA 3. İDARİ TAM YARGI MAHKEMESİ",
            "decision_date": "24.11.2025",
            "decision_number": "2025/1247",
            "judge": "Mahkeme Başkanı: Hakim Murat TUFAN"
        },
        "bank": {
            "name": "T.C. ZİRAAT BANKASI A.Ş.",
            "address": "Alparslan Türkeş Caddesi, No: 5/A, Ulus, Altındağ/ANKARA",
            "phone": "+90 312 584 20 00",
            "tax_office": "Ankara Vergi Dairesi",
            "tax_number": "0560003354",
            "logo_url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0b/Ziraat_Bankas%C4%B1_logo.svg/1200px-Ziraat_Bankas%C4%B1_logo.svg.png"
        },
        "company": {
            "name": "E.P.A LOJİSTİK VE İLAÇ TAŞIMA",
            "address": "Folkart Towers A Blok Kat:23 No:2301 Bayraklı/İzmir",
            "tax_office": "Çankaya Vergi Dairesi",
            "tax_number": "1234567890",
            "representative": "Eren ATEŞ - Yönetici"
        },
        "agreement": {
            "total_amount": 172400252.32,
            "blocked_account_amount": 93249867.84,
            "accrued_interest": 79150384.48,
            "installment_count": 4,
            "installment_amount": 43100063.08,
            "iban": "TR98 0001 0012 3456 7890 1234 56",
            "installments": [
                {
                    "number": 1,
                    "amount": 43100063.08,
                    "due_date": "30.12.2025",
                    "status": "Beklemede"
                },
                {
                    "number": 2,
                    "amount": 43100063.08,
                    "due_date": "30.01.2026",
                    "status": "Beklemede"
                },
                {
                    "number": 3,
                    "amount": 43100063.08,
                    "due_date": "28.02.2026",
                    "status": "Beklemede"
                },
                {
                    "number": 4,
                    "amount": 43100063.08,
                    "due_date": "30.03.2026",
                    "status": "Beklemede"
                }
            ]
        },
        "legal_basis": [
            "İşbu ödeme planı, Ankara 3. İdari Tam Yargı Mahkemesi'nin 24.11.2025 tarih ve 2025/1247 sayılı kararı ile kesinleşmiş olup, 2577 sayılı İdari Yargılama Usulü Kanunu hükümleri uyarınca düzenlenmiştir.",
            "Mahkeme kararı gereğince, T.C. Ziraat Bankası A.Ş. nezdinde E.P.A Lojistik ve İlaç Taşıma şirketine ait IBAN: TR98 0001 0012 3456 7890 1234 56 numaralı hesapta bulunan 93.249.867,84 TL'lik blokeli tutar ile birlikte tahakkuk eden faiz ve diğer fer'i alacaklar dahil olmak üzere toplam 172.400.252,32 TL'lik alacağın tasfiye edilmesine karar verilmiştir.",
            "Ödemenin 4 (dört) eşit taksit halinde, AYLIK periyotlarla aşağıda belirtilen vade tarihlerinde yapılması hususu mahkeme kararı ile kesinleşmiştir.",
            "İlk taksit ödemesi 30 Aralık 2025 tarihinde, müteakip ödemeler her ayın 30'unda (Şubat ayı için 28'inde) gerçekleştirilecektir.",
            "Her bir taksit tutarı 43.100.063,08 TL olarak belirlenmiş olup, ödemeler yukarıda belirtilen IBAN numarasına yapılacaktır.",
            "2004 sayılı İcra ve İflas Kanunu'nun 349. maddesi uyarınca, vade tarihlerinde ödemede gecikilmesi halinde %20 yasal faiz tahakkuk edecektir.",
            "Taksitlerden herhangi birinin vadesinde tam olarak ödenmemesi durumunda, İcra ve İflas Kanunu'nun ilgili hükümleri gereğince kalan taksitlerin tamamı muaccel hale gelecek ve derhal icra takibi başlatılacaktır.",
            "İşbu ödeme planı, 6100 sayılı Hukuk Muhakemeleri Kanunu ve 2577 sayılı İdari Yargılama Usulü Kanunu çerçevesinde bağlayıcı niteliktedir ve tarafları kesin olarak bağlamaktadır.",
            "Mahkeme kararının kesinleşmesinden sonra bu ödeme planına karşı herhangi bir hukuki yol başvurusu yapılamaz. 2577 sayılı Kanun'un 28. maddesi gereğince temyiz yolu kapalıdır.",
            "Taraflar, işbu ödeme planında belirtilen hususları kabul ve taahhüt etmiş olup, yerine getirilmemesi durumunda mahkeme kararı icra edilecek ve cezai yaptırımlar uygulanacaktır."
        ],
        "execution_clause": "İşbu ödeme planı, Ankara 3. İdari Tam Yargı Mahkemesi'nin yukarıda belirtilen kararı ile EMREDİLMİŞTİR. Karar 24.11.2025 tarihinde kesinleşmiş olup, taraflarca derhal uygulanması zorunludur. 2577 sayılı Kanun'un 28. maddesi gereğince bu karara karşı 15 gün içinde temyiz yolu kapalıdır.",
        "qr_code_text": "Bu belgenin doğruluğu QR kod ile sorgulanabilir.\nBelge No: İTYM 2025/1247 K.\nDoğrulama: https://uyap.gov.tr/verify/ITYM2025-1247",
        "signatures": {
            "court": "Ankara 3. İdari Tam Yargı Mahkemesi",
            "judge": "Hakim Murat TUFAN",
            "judge_stamp": "ANKARA 3. İDARİ TAM YARGI MAHKEMESİ\nHAKİM: MURAT TUFAN\nT.C.",
            "judge_signature": "M. Tufan",
            "clerk": "Mahkeme Kâtibi: Mehmet KAYA",
            "bank_representative": "Ziraat Bankası Yetkili İmza",
            "bank_stamp": "T.C. ZİRAAT BANKASI A.Ş.\nGENEL MÜDÜRLÜK\nANKARA",
            "bank_signature": "Ahmet YILMAZ\nGenel Müdür Yardımcısı",
            "company_representative": "E.P.A Lojistik Yönetici - Eren ATEŞ",
            "company_stamp": "E.P.A LOJİSTİK VE İLAÇ TAŞIMA\nVERGİ NO: 1234567890\nİZMİR",
            "company_signature": "ATEŞ"
        }
    }
    
    return payment_plan

# ==================== INCOME ENDPOINTS ====================

@api_router.post("/incomes", response_model=Income)
async def create_income(income: IncomeCreate):
    income_obj = Income(**income.model_dump())
    doc = income_obj.model_dump()
    await db.incomes.insert_one(doc)
    return income_obj

@api_router.get("/incomes", response_model=List[Income])
async def get_incomes():
    incomes = await db.incomes.find({}, {"_id": 0}).to_list(10000)
    return incomes

@api_router.put("/incomes/{income_id}", response_model=Income)
async def update_income(income_id: str, income: IncomeCreate):
    result = await db.incomes.find_one_and_update(
        {"id": income_id},
        {"$set": income.model_dump()},
        return_document=True
    )
    if not result:
        raise HTTPException(status_code=404, detail="Gelir bulunamadı")
    return Income(**result)

@api_router.delete("/incomes/{income_id}")
async def delete_income(income_id: str):
    result = await db.incomes.delete_one({"id": income_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Gelir bulunamadı")
    return {"message": "Gelir silindi"}

# ==================== EXPENSE ENDPOINTS ====================

@api_router.post("/expenses", response_model=Expense)
async def create_expense(expense: ExpenseCreate):
    expense_obj = Expense(**expense.model_dump())
    doc = expense_obj.model_dump()
    await db.expenses.insert_one(doc)
    return expense_obj

@api_router.get("/expenses", response_model=List[Expense])
async def get_expenses():
    expenses = await db.expenses.find({}, {"_id": 0}).to_list(10000)
    return expenses

@api_router.put("/expenses/{expense_id}", response_model=Expense)
async def update_expense(expense_id: str, expense: ExpenseCreate):
    result = await db.incomes.find_one_and_update(
        {"id": expense_id},
        {"$set": expense.model_dump()},
        return_document=True
    )
    if not result:
        raise HTTPException(status_code=404, detail="Gider bulunamadı")
    return Expense(**result)

@api_router.delete("/expenses/{expense_id}")
async def delete_expense(expense_id: str):
    result = await db.expenses.delete_one({"id": expense_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Gider bulunamadı")
    return {"message": "Gider silindi"}

# ==================== BANK ACCOUNT ENDPOINTS ====================

@api_router.post("/bank-accounts", response_model=BankAccount)
async def create_bank_account(account: BankAccountCreate):
    account_obj = BankAccount(**account.model_dump())
    doc = account_obj.model_dump()
    await db.bank_accounts.insert_one(doc)
    return account_obj

@api_router.get("/bank-accounts", response_model=List[BankAccount])
async def get_bank_accounts():
    accounts = await db.bank_accounts.find({}, {"_id": 0}).to_list(10000)
    return accounts

@api_router.put("/bank-accounts/{account_id}", response_model=BankAccount)
async def update_bank_account(account_id: str, account: BankAccountCreate):
    result = await db.bank_accounts.find_one_and_update(
        {"id": account_id},
        {"$set": account.model_dump()},
        return_document=True
    )
    if not result:
        raise HTTPException(status_code=404, detail="Hesap bulunamadı")
    return BankAccount(**result)

@api_router.delete("/bank-accounts/{account_id}")
async def delete_bank_account(account_id: str):
    result = await db.bank_accounts.delete_one({"id": account_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Hesap bulunamadı")
    return {"message": "Hesap silindi"}

# ==================== BANK DEBT ENDPOINTS ====================

@api_router.post("/bank-debts", response_model=BankDebt)
async def create_bank_debt(debt: BankDebtCreate):
    debt_obj = BankDebt(**debt.model_dump())
    doc = debt_obj.model_dump()
    await db.bank_debts.insert_one(doc)
    return debt_obj

@api_router.get("/bank-debts", response_model=List[BankDebt])
async def get_bank_debts():
    debts = await db.bank_debts.find({}, {"_id": 0}).to_list(10000)
    return debts

@api_router.put("/bank-debts/{debt_id}", response_model=BankDebt)
async def update_bank_debt(debt_id: str, debt: BankDebtCreate):
    result = await db.bank_debts.find_one_and_update(
        {"id": debt_id},
        {"$set": debt.model_dump()},
        return_document=True
    )
    if not result:
        raise HTTPException(status_code=404, detail="Borç bulunamadı")
    return BankDebt(**result)

@api_router.delete("/bank-debts/{debt_id}")
async def delete_bank_debt(debt_id: str):
    result = await db.bank_debts.delete_one({"id": debt_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Borç bulunamadı")
    return {"message": "Borç silindi"}

# ==================== BANK RECEIVABLE ENDPOINTS ====================

@api_router.post("/bank-receivables", response_model=BankReceivable)
async def create_bank_receivable(receivable: BankReceivableCreate):
    receivable_obj = BankReceivable(**receivable.model_dump())
    
    # Calculate overdue days and late fee
    due_date_obj = datetime.fromisoformat(receivable_obj.due_date)
    today = datetime.now(timezone.utc)
    if today.date() > due_date_obj.date():
        receivable_obj.overdue_days = (today.date() - due_date_obj.date()).days
        if receivable_obj.late_fee_rate > 0:
            receivable_obj.late_fee = receivable_obj.remaining_amount * (receivable_obj.late_fee_rate / 100) * receivable_obj.overdue_days
    
    doc = receivable_obj.model_dump()
    await db.bank_receivables.insert_one(doc)
    return receivable_obj

@api_router.get("/bank-receivables", response_model=List[BankReceivable])
async def get_bank_receivables(
    status: Optional[str] = None,
    overdue: Optional[bool] = None,
    search: Optional[str] = None
):
    query = {}
    
    if status:
        query["status"] = status
    
    if search:
        query["$or"] = [
            {"debtor_name": {"$regex": search, "$options": "i"}},
            {"invoice_number": {"$regex": search, "$options": "i"}},
            {"account_number": {"$regex": search, "$options": "i"}}
        ]
    
    receivables = await db.bank_receivables.find(query, {"_id": 0}).to_list(10000)
    
    # Update overdue status for each receivable
    today = datetime.now(timezone.utc)
    for rec in receivables:
        due_date_obj = datetime.fromisoformat(rec['due_date'])
        if today.date() > due_date_obj.date():
            overdue_days = (today.date() - due_date_obj.date()).days
            rec['overdue_days'] = overdue_days
            if rec.get('late_fee_rate', 0) > 0 and rec.get('remaining_amount', 0) > 0:
                rec['late_fee'] = rec['remaining_amount'] * (rec['late_fee_rate'] / 100) * overdue_days
    
    if overdue is not None:
        receivables = [r for r in receivables if (r.get('overdue_days', 0) > 0) == overdue]
    
    return receivables

@api_router.put("/bank-receivables/{receivable_id}", response_model=BankReceivable)
async def update_bank_receivable(receivable_id: str, receivable: BankReceivableCreate):
    # Calculate overdue days and late fee
    due_date_obj = datetime.fromisoformat(receivable.due_date)
    today = datetime.now(timezone.utc)
    overdue_days = 0
    late_fee = 0
    
    if today.date() > due_date_obj.date():
        overdue_days = (today.date() - due_date_obj.date()).days
        if receivable.late_fee_rate > 0:
            late_fee = receivable.remaining_amount * (receivable.late_fee_rate / 100) * overdue_days
    
    update_data = receivable.model_dump()
    update_data['overdue_days'] = overdue_days
    update_data['late_fee'] = late_fee
    
    result = await db.bank_receivables.find_one_and_update(
        {"id": receivable_id},
        {"$set": update_data},
        return_document=True
    )
    if not result:
        raise HTTPException(status_code=404, detail="Alacak bulunamadı")
    return BankReceivable(**result)

@api_router.delete("/bank-receivables/{receivable_id}")
async def delete_bank_receivable(receivable_id: str):
    result = await db.bank_receivables.delete_one({"id": receivable_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Alacak bulunamadı")
    return {"message": "Alacak silindi"}

@api_router.post("/bank-receivables/{receivable_id}/payment")
async def add_payment_to_receivable(receivable_id: str, payment: PaymentRecord):
    receivable = await db.bank_receivables.find_one({"id": receivable_id})
    if not receivable:
        raise HTTPException(status_code=404, detail="Alacak bulunamadı")
    
    # Update payment history
    payment_history = receivable.get('payment_history', [])
    payment_history.append(payment.model_dump())
    
    # Update remaining and paid amounts
    paid_amount = receivable.get('paid_amount', 0) + payment.payment_amount
    remaining_amount = receivable['amount'] - paid_amount
    
    # Update status based on payment
    status = "Ödenmedi"
    if remaining_amount <= 0:
        status = "Tamamen Ödendi"
        remaining_amount = 0
    elif paid_amount > 0:
        status = "Kısmen Ödendi"
    
    await db.bank_receivables.update_one(
        {"id": receivable_id},
        {"$set": {
            "payment_history": payment_history,
            "paid_amount": paid_amount,
            "remaining_amount": remaining_amount,
            "status": status
        }}
    )
    
    return {"message": "Ödeme kaydedildi", "remaining_amount": remaining_amount}

@api_router.get("/bank-receivables/stats/summary")
async def get_receivables_summary():
    receivables = await db.bank_receivables.find({}, {"_id": 0}).to_list(10000)
    
    total_receivables = len(receivables)
    total_amount = sum([r['amount'] for r in receivables])
    total_remaining = sum([r['remaining_amount'] for r in receivables])
    total_paid = sum([r.get('paid_amount', 0) for r in receivables])
    
    today = datetime.now(timezone.utc)
    
    # Vade durumu sınıflandırması
    not_due = 0
    overdue_0_30 = 0
    overdue_31_60 = 0
    overdue_61_90 = 0
    overdue_90_plus = 0
    total_overdue_amount = 0
    
    for rec in receivables:
        due_date = datetime.fromisoformat(rec['due_date'])
        if today.date() <= due_date.date():
            not_due += rec['remaining_amount']
        else:
            days_overdue = (today.date() - due_date.date()).days
            amount = rec['remaining_amount']
            total_overdue_amount += amount
            
            if days_overdue <= 30:
                overdue_0_30 += amount
            elif days_overdue <= 60:
                overdue_31_60 += amount
            elif days_overdue <= 90:
                overdue_61_90 += amount
            else:
                overdue_90_plus += amount
    
    # Durum bazlı istatistikler
    status_counts = {}
    for rec in receivables:
        status = rec.get('status', 'Ödenmedi')
        status_counts[status] = status_counts.get(status, 0) + 1
    
    return {
        "total_receivables": total_receivables,
        "total_amount": total_amount,
        "total_remaining": total_remaining,
        "total_paid": total_paid,
        "collection_rate": (total_paid / total_amount * 100) if total_amount > 0 else 0,
        "overdue_summary": {
            "not_due": not_due,
            "overdue_0_30": overdue_0_30,
            "overdue_31_60": overdue_31_60,
            "overdue_61_90": overdue_61_90,
            "overdue_90_plus": overdue_90_plus,
            "total_overdue": total_overdue_amount
        },
        "status_counts": status_counts
    }

# ==================== LAWSUIT ENDPOINTS ====================

@api_router.post("/lawsuits", response_model=Lawsuit)
async def create_lawsuit(lawsuit: LawsuitCreate):
    lawsuit_obj = Lawsuit(**lawsuit.model_dump())
    doc = lawsuit_obj.model_dump()
    await db.lawsuits.insert_one(doc)
    return lawsuit_obj

@api_router.get("/lawsuits", response_model=List[Lawsuit])
async def get_lawsuits():
    lawsuits = await db.lawsuits.find({}, {"_id": 0}).to_list(10000)
    return lawsuits

@api_router.put("/lawsuits/{lawsuit_id}", response_model=Lawsuit)
async def update_lawsuit(lawsuit_id: str, lawsuit: LawsuitCreate):
    result = await db.lawsuits.find_one_and_update(
        {"id": lawsuit_id},
        {"$set": lawsuit.model_dump()},
        return_document=True
    )
    if not result:
        raise HTTPException(status_code=404, detail="Dava bulunamadı")
    return Lawsuit(**result)

@api_router.delete("/lawsuits/{lawsuit_id}")
async def delete_lawsuit(lawsuit_id: str):
    result = await db.lawsuits.delete_one({"id": lawsuit_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Dava bulunamadı")
    return {"message": "Dava silindi"}

# ==================== FILE UPLOAD ====================

@api_router.post("/upload")
async def upload_file(file: UploadFile = File(...), lawsuit_id: str = Form(...)):
    try:
        # Create unique filename
        file_extension = file.filename.split('.')[-1]
        unique_filename = f"{uuid.uuid4()}.{file_extension}"
        file_path = UPLOAD_DIR / unique_filename
        
        # Save file
        contents = await file.read()
        with open(file_path, 'wb') as f:
            f.write(contents)
        
        # Update lawsuit with file path
        lawsuit = await db.lawsuits.find_one({"id": lawsuit_id})
        if lawsuit:
            files = lawsuit.get('files', [])
            files.append(str(file_path))
            await db.lawsuits.update_one(
                {"id": lawsuit_id},
                {"$set": {"files": files}}
            )
        
        return {"filename": unique_filename, "path": str(file_path)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ==================== SEED DATA ENDPOINT ====================

@api_router.post("/seed/initial-data")
async def seed_initial_data():
    """Başlangıç verileri ekle: Müşteriler, Ürünler"""
    
    # Müşteri verilerini kontrol et
    existing_customers = await db.customers.count_documents({})
    if existing_customers == 0:
        customers = [
            {"name": "Kafi Eczanesi", "tax_number": "1234567890", "tax_office": "Ankara VD", "address": "Kızılay, Ankara", "phone": "+90 312 111 11 11"},
            {"name": "Mehmet Ali İlaç Deposu", "tax_number": "2345678901", "tax_office": "İstanbul VD", "address": "Beşiktaş, İstanbul", "phone": "+90 212 222 22 22"},
            {"name": "Serhat Sağlık Hizmetleri", "tax_number": "3456789012", "tax_office": "İzmir VD", "address": "Karşıyaka, İzmir", "phone": "+90 232 333 33 33"},
            {"name": "Kemal Medikal", "tax_number": "4567890123", "tax_office": "Bursa VD", "address": "Osmangazi, Bursa", "phone": "+90 224 444 44 44"},
            {"name": "Uğur Farma A.Ş.", "tax_number": "5678901234", "tax_office": "Antalya VD", "address": "Muratpaşa, Antalya", "phone": "+90 242 555 55 55"},
            {"name": "Sadık Hastane Eczanesi", "tax_number": "6789012345", "tax_office": "Gaziantep VD", "address": "Şehitkamil, Gaziantep", "phone": "+90 342 666 66 66"},
            {"name": "Ahmet İlaç Dağıtım", "tax_number": "7890123456", "tax_office": "Konya VD", "address": "Selçuklu, Konya", "phone": "+90 332 777 77 77"},
            {"name": "Yılmaz Sağlık Grubu", "tax_number": "8901234567", "tax_office": "Adana VD", "address": "Seyhan, Adana", "phone": "+90 322 888 88 88"}
        ]
        
        for customer_data in customers:
            customer_obj = Customer(**customer_data)
            await db.customers.insert_one(customer_obj.model_dump())
    
    # Ürün verilerini kontrol et
    existing_products = await db.products.count_documents({})
    if existing_products == 0:
        products = [
            # Kanser İlaçları - Kırmızı Reçete
            {"name": "Herceptin 440mg", "category": "Kanser İlaçları", "prescription_type": "Kırmızı Reçete", "unit_price": 8500.00, "description": "Trastuzumab - Meme kanseri tedavisi"},
            {"name": "MabThera 500mg", "category": "Kanser İlaçları", "prescription_type": "Kırmızı Reçete", "unit_price": 6200.00, "description": "Rituximab - Lenfoma tedavisi"},
            {"name": "Avastin 400mg", "category": "Kanser İlaçları", "prescription_type": "Kırmızı Reçete", "unit_price": 5800.00, "description": "Bevacizumab - Kolorektal kanser"},
            {"name": "Opdivo 100mg", "category": "Kanser İlaçları", "prescription_type": "Kırmızı Reçete", "unit_price": 12000.00, "description": "Nivolumab - İmmünoterapi"},
            {"name": "Keytruda 100mg", "category": "Kanser İlaçları", "prescription_type": "Kırmızı Reçete", "unit_price": 15000.00, "description": "Pembrolizumab - Akciğer kanseri"},
            {"name": "Tagrisso 80mg", "category": "Kanser İlaçları", "prescription_type": "Kırmızı Reçete", "unit_price": 18000.00, "description": "Osimertinib - EGFR mutant akciğer kanseri"},
            {"name": "Erbitux 100mg", "category": "Kanser İlaçları", "prescription_type": "Kırmızı Reçete", "unit_price": 4500.00, "description": "Cetuximab - Kolon kanseri"},
            {"name": "Tecentriq 1200mg", "category": "Kanser İlaçları", "prescription_type": "Kırmızı Reçete", "unit_price": 13500.00, "description": "Atezolizumab - İmmünoterapi"},
            {"name": "Yervoy 50mg", "category": "Kanser İlaçları", "prescription_type": "Kırmızı Reçete", "unit_price": 16000.00, "description": "Ipilimumab - Melanom tedavisi"},
            {"name": "Lynparza 150mg", "category": "Kanser İlaçları", "prescription_type": "Kırmızı Reçete", "unit_price": 14000.00, "description": "Olaparib - Over kanseri"},
            {"name": "Zejula 100mg", "category": "Kanser İlaçları", "prescription_type": "Kırmızı Reçete", "unit_price": 13000.00, "description": "Niraparib - Over kanseri idame tedavisi"},
            {"name": "Enhertu 100mg", "category": "Kanser İlaçları", "prescription_type": "Kırmızı Reçete", "unit_price": 19000.00, "description": "Trastuzumab deruxtecan - HER2+ meme kanseri"},
            
            # Kemoterapi İlaçları - Kırmızı Reçete
            {"name": "Taxol 100mg", "category": "Kemoterapi İlaçları", "prescription_type": "Kırmızı Reçete", "unit_price": 850.00, "description": "Paclitaxel - Kemoterapi"},
            {"name": "Gemzar 1000mg", "category": "Kemoterapi İlaçları", "prescription_type": "Kırmızı Reçete", "unit_price": 420.00, "description": "Gemcitabine - Pankreas kanseri"},
            {"name": "Carboplatin 450mg", "category": "Kemoterapi İlaçları", "prescription_type": "Kırmızı Reçete", "unit_price": 180.00, "description": "Carboplatin - Over kanseri kemoterapi"},
            {"name": "Cisplatin 50mg", "category": "Kemoterapi İlaçları", "prescription_type": "Kırmızı Reçete", "unit_price": 95.00, "description": "Cisplatin - Testis kanseri"},
            {"name": "Doxorubicin 50mg", "category": "Kemoterapi İlaçları", "prescription_type": "Kırmızı Reçete", "unit_price": 320.00, "description": "Doxorubicin - Meme kanseri kemoterapi"},
            {"name": "Cyclophosphamide 1g", "category": "Kemoterapi İlaçları", "prescription_type": "Kırmızı Reçete", "unit_price": 145.00, "description": "Cyclophosphamide - Lenfoma tedavisi"},
            {"name": "Vincristine 1mg", "category": "Kemoterapi İlaçları", "prescription_type": "Kırmızı Reçete", "unit_price": 78.00, "description": "Vincristine - Lösemi tedavisi"},
            {"name": "Methotrexate 50mg", "category": "Kemoterapi İlaçları", "prescription_type": "Kırmızı Reçete", "unit_price": 65.00, "description": "Methotrexate - Kemoterapötik ajan"},
            
            # Sinir Sistemi İlaçları - Yeşil Reçete
            {"name": "Xanax 1mg", "category": "Sinir Sistemi İlaçları", "prescription_type": "Yeşil Reçete", "unit_price": 45.00, "description": "Alprazolam - Anksiyete tedavisi"},
            {"name": "Diazepam 10mg", "category": "Sinir Sistemi İlaçları", "prescription_type": "Yeşil Reçete", "unit_price": 28.00, "description": "Diazepam - Kas gevşetici"},
            {"name": "Valium 5mg", "category": "Sinir Sistemi İlaçları", "prescription_type": "Yeşil Reçete", "unit_price": 32.00, "description": "Diazepam - Anksiyolitik"},
            {"name": "Lexomil 6mg", "category": "Sinir Sistemi İlaçları", "prescription_type": "Yeşil Reçete", "unit_price": 38.00, "description": "Bromazepam - Anksiyete bozukluğu"},
            {"name": "Tavor 2.5mg", "category": "Sinir Sistemi İlaçları", "prescription_type": "Yeşil Reçete", "unit_price": 52.00, "description": "Lorazepam - Anksiyete tedavisi"},
            {"name": "Stilnox 10mg", "category": "Sinir Sistemi İlaçları", "prescription_type": "Yeşil Reçete", "unit_price": 48.00, "description": "Zolpidem - Uyku bozukluğu"},
            {"name": "Zopiklon 7.5mg", "category": "Sinir Sistemi İlaçları", "prescription_type": "Yeşil Reçete", "unit_price": 35.00, "description": "Zopiclone - Uykusuzluk tedavisi"},
            {"name": "Klobazam 10mg", "category": "Sinir Sistemi İlaçları", "prescription_type": "Yeşil Reçete", "unit_price": 42.00, "description": "Clobazam - Epilepsi tedavisi"},
            {"name": "Tramadol 100mg", "category": "Sinir Sistemi İlaçları", "prescription_type": "Yeşil Reçete", "unit_price": 56.00, "description": "Tramadol - Orta-şiddetli ağrı kesici"},
            {"name": "Lyrica 150mg", "category": "Sinir Sistemi İlaçları", "prescription_type": "Yeşil Reçete", "unit_price": 125.00, "description": "Pregabalin - Nöropatik ağrı"},
            {"name": "Neurontin 300mg", "category": "Sinir Sistemi İlaçları", "prescription_type": "Yeşil Reçete", "unit_price": 98.00, "description": "Gabapentin - Epilepsi ve ağrı"},
            {"name": "Rivotril 2mg", "category": "Sinir Sistemi İlaçları", "prescription_type": "Yeşil Reçete", "unit_price": 45.00, "description": "Clonazepam - Epilepsi tedavisi"},
            
            # Antibiyotikler - Normal Reçete
            {"name": "Augmentin 1000mg", "category": "Antibiyotikler", "prescription_type": "Normal Reçete", "unit_price": 85.00, "description": "Amoksisilin-klavulanik asit"},
            {"name": "Zinnat 500mg", "category": "Antibiyotikler", "prescription_type": "Normal Reçete", "unit_price": 72.00, "description": "Cefuroxime axetil - Sefalosporin"},
            {"name": "Klacid 500mg", "category": "Antibiyotikler", "prescription_type": "Normal Reçete", "unit_price": 95.00, "description": "Clarithromycin - Makrolid antibiyotik"},
            {"name": "Zithromax 500mg", "category": "Antibiyotikler", "prescription_type": "Normal Reçete", "unit_price": 68.00, "description": "Azithromycin - Solunum yolu enfeksiyonu"},
            {"name": "Ciprofloxacin 500mg", "category": "Antibiyotikler", "prescription_type": "Normal Reçete", "unit_price": 42.00, "description": "Ciprofloxacin - Kinolon antibiyotik"},
            {"name": "Flagyl 500mg", "category": "Antibiyotikler", "prescription_type": "Normal Reçete", "unit_price": 38.00, "description": "Metronidazole - Anaerobik enfeksiyon"},
            {"name": "Keflex 500mg", "category": "Antibiyotikler", "prescription_type": "Normal Reçete", "unit_price": 55.00, "description": "Cephalexin - Sefalosporin"},
            {"name": "Bactrim DS", "category": "Antibiyotikler", "prescription_type": "Normal Reçete", "unit_price": 32.00, "description": "Trimethoprim-sulfamethoxazole"},
            {"name": "Doxycycline 100mg", "category": "Antibiyotikler", "prescription_type": "Normal Reçete", "unit_price": 28.00, "description": "Doxycycline - Tetrasiklin antibiyotik"},
            {"name": "Amoxil 500mg", "category": "Antibiyotikler", "prescription_type": "Normal Reçete", "unit_price": 35.00, "description": "Amoxicillin - Penisilin antibiyotik"},
            {"name": "Ceftriaxone 1g", "category": "Antibiyotikler", "prescription_type": "Normal Reçete", "unit_price": 125.00, "description": "Ceftriaxone - IV/IM antibiyotik"},
            {"name": "Meropenem 1g", "category": "Antibiyotikler", "prescription_type": "Normal Reçete", "unit_price": 285.00, "description": "Meropenem - Karbapenem antibiyotik"},
            {"name": "Vancomycin 500mg", "category": "Antibiyotikler", "prescription_type": "Normal Reçete", "unit_price": 195.00, "description": "Vancomycin - MRSA tedavisi"},
            {"name": "Linezolid 600mg", "category": "Antibiyotikler", "prescription_type": "Normal Reçete", "unit_price": 420.00, "description": "Linezolid - Gram pozitif bakteriler"},
            
            # Psikiyatrik İlaçlar - Kırmızı/Yeşil Reçete
            {"name": "Prozac 20mg", "category": "Psikiyatrik İlaçlar", "prescription_type": "Kırmızı Reçete", "unit_price": 65.00, "description": "Fluoxetine - Antidepresan"},
            {"name": "Zoloft 50mg", "category": "Psikiyatrik İlaçlar", "prescription_type": "Kırmızı Reçete", "unit_price": 72.00, "description": "Sertraline - Depresyon tedavisi"},
            {"name": "Cipralex 10mg", "category": "Psikiyatrik İlaçlar", "prescription_type": "Kırmızı Reçete", "unit_price": 85.00, "description": "Escitalopram - SSRI antidepresan"},
            {"name": "Risperdal 2mg", "category": "Psikiyatrik İlaçlar", "prescription_type": "Kırmızı Reçete", "unit_price": 125.00, "description": "Risperidone - Antipsikotik"},
            {"name": "Zyprexa 10mg", "category": "Psikiyatrik İlaçlar", "prescription_type": "Kırmızı Reçete", "unit_price": 185.00, "description": "Olanzapine - Şizofreni tedavisi"},
            {"name": "Seroquel 200mg", "category": "Psikiyatrik İlaçlar", "prescription_type": "Kırmızı Reçete", "unit_price": 145.00, "description": "Quetiapine - Bipolar bozukluk"},
            {"name": "Abilify 10mg", "category": "Psikiyatrik İlaçlar", "prescription_type": "Kırmızı Reçete", "unit_price": 165.00, "description": "Aripiprazole - Antipsikotik"},
            {"name": "Lamictal 100mg", "category": "Psikiyatrik İlaçlar", "prescription_type": "Kırmızı Reçete", "unit_price": 95.00, "description": "Lamotrigine - Bipolar bozukluk"},
            
            # Kardiyovasküler İlaçlar - Normal Reçete
            {"name": "Coraspin 100mg", "category": "Kardiyovasküler İlaçlar", "prescription_type": "Normal Reçete", "unit_price": 18.00, "description": "Aspirin - Kan sulandırıcı"},
            {"name": "Plavix 75mg", "category": "Kardiyovasküler İlaçlar", "prescription_type": "Normal Reçete", "unit_price": 125.00, "description": "Clopidogrel - Antiplatelet"},
            {"name": "Lipitor 20mg", "category": "Kardiyovasküler İlaçlar", "prescription_type": "Normal Reçete", "unit_price": 85.00, "description": "Atorvastatin - Kolesterol düşürücü"},
            {"name": "Crestor 10mg", "category": "Kardiyovasküler İlaçlar", "prescription_type": "Normal Reçete", "unit_price": 95.00, "description": "Rosuvastatin - Statin"},
            {"name": "Norvasc 10mg", "category": "Kardiyovasküler İlaçlar", "prescription_type": "Normal Reçete", "unit_price": 42.00, "description": "Amlodipine - Kalsiyum kanal blokeri"},
            {"name": "Concor 5mg", "category": "Kardiyovasküler İlaçlar", "prescription_type": "Normal Reçete", "unit_price": 55.00, "description": "Bisoprolol - Beta bloker"},
            {"name": "Diovan 160mg", "category": "Kardiyovasküler İlaçlar", "prescription_type": "Normal Reçete", "unit_price": 75.00, "description": "Valsartan - ARB"},
            {"name": "Lasix 40mg", "category": "Kardiyovasküler İlaçlar", "prescription_type": "Normal Reçete", "unit_price": 25.00, "description": "Furosemide - Diüretik"},
            
            # Diyabet İlaçları - Normal Reçete
            {"name": "Glucophage 1000mg", "category": "Diyabet İlaçları", "prescription_type": "Normal Reçete", "unit_price": 45.00, "description": "Metformin - Tip 2 diyabet"},
            {"name": "Januvia 100mg", "category": "Diyabet İlaçları", "prescription_type": "Normal Reçete", "unit_price": 185.00, "description": "Sitagliptin - DPP-4 inhibitörü"},
            {"name": "Galvus Met 50/1000mg", "category": "Diyabet İlaçları", "prescription_type": "Normal Reçete", "unit_price": 165.00, "description": "Vildagliptin-Metformin kombinasyon"},
            {"name": "Jardiance 10mg", "category": "Diyabet İlaçları", "prescription_type": "Normal Reçete", "unit_price": 225.00, "description": "Empagliflozin - SGLT2 inhibitörü"},
            {"name": "Trulicity 1.5mg", "category": "Diyabet İlaçları", "prescription_type": "Normal Reçete", "unit_price": 385.00, "description": "Dulaglutide - GLP-1 agonisti"},
            {"name": "Lantus Solostar", "category": "Diyabet İlaçları", "prescription_type": "Normal Reçete", "unit_price": 145.00, "description": "Insulin glargine - Bazal insülin"},
            {"name": "Novorapid FlexPen", "category": "Diyabet İlaçları", "prescription_type": "Normal Reçete", "unit_price": 125.00, "description": "Insulin aspart - Hızlı etkili insülin"},
            
            # Solunum Sistemi İlaçları - Normal Reçete
            {"name": "Ventolin İnhaler", "category": "Solunum Sistemi İlaçları", "prescription_type": "Normal Reçete", "unit_price": 55.00, "description": "Salbutamol - Astım tedavisi"},
            {"name": "Seretide Diskus 500", "category": "Solunum Sistemi İlaçları", "prescription_type": "Normal Reçete", "unit_price": 185.00, "description": "Salmeterol-Fluticasone - Astım"},
            {"name": "Symbicort Turbuhaler", "category": "Solunum Sistemi İlaçları", "prescription_type": "Normal Reçete", "unit_price": 165.00, "description": "Budesonide-Formoterol - KOAH"},
            {"name": "Spiriva Respimat", "category": "Solunum Sistemi İlaçları", "prescription_type": "Normal Reçete", "unit_price": 225.00, "description": "Tiotropium - KOAH tedavisi"},
            {"name": "Montelukast 10mg", "category": "Solunum Sistemi İlaçları", "prescription_type": "Normal Reçete", "unit_price": 65.00, "description": "Montelukast - Lökotrien antagonisti"},
            
            # Gastrointestinal İlaçlar - Normal Reçete
            {"name": "Nexium 40mg", "category": "Gastrointestinal İlaçlar", "prescription_type": "Normal Reçete", "unit_price": 85.00, "description": "Esomeprazole - Proton pompa inhibitörü"},
            {"name": "Controloc 40mg", "category": "Gastrointestinal İlaçlar", "prescription_type": "Normal Reçete", "unit_price": 68.00, "description": "Pantoprazole - PPI"},
            {"name": "Motilium 10mg", "category": "Gastrointestinal İlaçlar", "prescription_type": "Normal Reçete", "unit_price": 32.00, "description": "Domperidone - Bulantı önleyici"},
            {"name": "Loperamide 2mg", "category": "Gastrointestinal İlaçlar", "prescription_type": "Normal Reçete", "unit_price": 18.00, "description": "Loperamide - Diyare tedavisi"},
            {"name": "Duphalac Şurup", "category": "Gastrointestinal İlaçlar", "prescription_type": "Normal Reçete", "unit_price": 45.00, "description": "Lactulose - Kabızlık tedavisi"},
            
            # Analjezikler - Normal/Yeşil Reçete
            {"name": "Parol 500mg", "category": "Analjezikler", "prescription_type": "Normal Reçete", "unit_price": 12.00, "description": "Paracetamol - Ağrı kesici"},
            {"name": "Voltaren 75mg", "category": "Analjezikler", "prescription_type": "Normal Reçete", "unit_price": 35.00, "description": "Diclofenac - NSAID"},
            {"name": "Cataflam 50mg", "category": "Analjezikler", "prescription_type": "Normal Reçete", "unit_price": 28.00, "description": "Diclofenac potassium - Antienflamatuar"},
            {"name": "Naprosyn 500mg", "category": "Analjezikler", "prescription_type": "Normal Reçete", "unit_price": 42.00, "description": "Naproxen - NSAID"},
            {"name": "Majezik 100mg", "category": "Analjezikler", "prescription_type": "Normal Reçete", "unit_price": 38.00, "description": "Dexketoprofen - Ağrı kesici"},
            {"name": "Morphine 10mg", "category": "Analjezikler", "prescription_type": "Kırmızı Reçete", "unit_price": 85.00, "description": "Morphine sulfate - Opioid analjezik"},
            {"name": "Fentanyl Patch 50mcg", "category": "Analjezikler", "prescription_type": "Kırmızı Reçete", "unit_price": 185.00, "description": "Fentanyl - Güçlü opioid"},
            
            # Vitamin ve Mineraller - Normal Reçete
            {"name": "Vitamin D3 1000 IU", "category": "Vitamin ve Mineraller", "prescription_type": "Normal Reçete", "unit_price": 25.00, "description": "Cholecalciferol - Vitamin D takviyesi"},
            {"name": "Calcium 600mg + D3", "category": "Vitamin ve Mineraller", "prescription_type": "Normal Reçete", "unit_price": 35.00, "description": "Kalsiyum-Vitamin D kombinasyonu"},
            {"name": "Demir 80mg", "category": "Vitamin ve Mineraller", "prescription_type": "Normal Reçete", "unit_price": 22.00, "description": "Ferrous sulfate - Anemi tedavisi"},
            {"name": "B12 1000mcg", "category": "Vitamin ve Mineraller", "prescription_type": "Normal Reçete", "unit_price": 38.00, "description": "Cyanocobalamin - B12 vitamini"},
            {"name": "Omega-3 1000mg", "category": "Vitamin ve Mineraller", "prescription_type": "Normal Reçete", "unit_price": 65.00, "description": "Balık yağı - Omega-3 takviyesi"},
            
            # Hormon İlaçları - Normal/Kırmızı Reçete
            {"name": "Euthyrox 100mcg", "category": "Hormon İlaçları", "prescription_type": "Normal Reçete", "unit_price": 28.00, "description": "Levothyroxine - Tiroid hormonu"},
            {"name": "Prednol 5mg", "category": "Hormon İlaçları", "prescription_type": "Normal Reçete", "unit_price": 18.00, "description": "Prednisolone - Kortikosteroid"},
            {"name": "Medrol 16mg", "category": "Hormon İlaçları", "prescription_type": "Normal Reçete", "unit_price": 45.00, "description": "Methylprednisolone - Steroid"},
            {"name": "Yasmin", "category": "Hormon İlaçları", "prescription_type": "Normal Reçete", "unit_price": 55.00, "description": "Drospirenone-Ethinyl estradiol - Doğum kontrolü"}
        ]
        
        for product_data in products:
            product_obj = Product(**product_data)
            await db.products.insert_one(product_obj.model_dump())
    
    customer_count = await db.customers.count_documents({})
    product_count = await db.products.count_documents({})
    
    return {
        "message": "Başlangıç verileri başarıyla yüklendi",
        "customers_added": customer_count,
        "products_added": product_count
    }

# ==================== STATISTICS ====================

@api_router.get("/statistics")
async def get_statistics():
    # Calculate totals
    incomes = await db.incomes.find({}, {"_id": 0}).to_list(10000)
    expenses = await db.expenses.find({}, {"_id": 0}).to_list(10000)
    bank_accounts = await db.bank_accounts.find({}, {"_id": 0}).to_list(10000)
    bank_debts = await db.bank_debts.find({}, {"_id": 0}).to_list(10000)
    bank_receivables = await db.bank_receivables.find({}, {"_id": 0}).to_list(10000)
    lawsuits = await db.lawsuits.find({}, {"_id": 0}).to_list(10000)
    
    total_income = sum([item['amount'] for item in incomes])
    total_expense = sum([item['amount'] for item in expenses])
    total_bank_balance = sum([item['balance'] for item in bank_accounts])
    total_debt = sum([item['remaining_amount'] for item in bank_debts])
    total_receivable = sum([item['remaining_amount'] for item in bank_receivables])
    
    active_lawsuits = len([l for l in lawsuits if l['status'] == 'Devam Ediyor'])
    
    return {
        "total_income": total_income,
        "total_expense": total_expense,
        "net_profit": total_income - total_expense,
        "total_bank_balance": total_bank_balance,
        "total_debt": total_debt,
        "total_receivable": total_receivable,
        "active_lawsuits": active_lawsuits,
        "total_lawsuits": len(lawsuits)
    }

# ==================== EXPORT ENDPOINTS ====================

@api_router.get("/export/excel")
async def export_to_excel():
    try:
        import openpyxl
        from openpyxl.styles import Font, PatternFill
        
        wb = openpyxl.Workbook()
        
        # Incomes sheet
        ws_income = wb.active
        ws_income.title = "Gelirler"
        ws_income.append(["Açıklama", "Tutar", "Kategori", "Tarih", "Notlar"])
        incomes = await db.incomes.find({}, {"_id": 0}).to_list(10000)
        for item in incomes:
            ws_income.append([item['description'], item['amount'], item['category'], item['date'], item.get('notes', '')])
        
        # Expenses sheet
        ws_expense = wb.create_sheet("Giderler")
        ws_expense.append(["Açıklama", "Tutar", "Kategori", "Tarih", "Notlar"])
        expenses = await db.expenses.find({}, {"_id": 0}).to_list(10000)
        for item in expenses:
            ws_expense.append([item['description'], item['amount'], item['category'], item['date'], item.get('notes', '')])
        
        # Save to BytesIO
        output = BytesIO()
        wb.save(output)
        output.seek(0)
        
        return StreamingResponse(
            output,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": "attachment; filename=epa_lojistik_rapor.xlsx"}
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ==================== DATA BACKUP/RESTORE ====================

@api_router.get("/backup/export-all-data")
async def export_all_data():
    """Tüm verileri yedekle"""
    try:
        data = {
            "customers": await db.customers.find({}, {"_id": 0}).to_list(10000),
            "products": await db.products.find({}, {"_id": 0}).to_list(10000),
            "invoices": await db.invoices.find({}, {"_id": 0}).to_list(10000),
            "incomes": await db.incomes.find({}, {"_id": 0}).to_list(10000),
            "expenses": await db.expenses.find({}, {"_id": 0}).to_list(10000),
            "bank_accounts": await db.bank_accounts.find({}, {"_id": 0}).to_list(10000),
            "bank_debts": await db.bank_debts.find({}, {"_id": 0}).to_list(10000),
            "bank_receivables": await db.bank_receivables.find({}, {"_id": 0}).to_list(10000),
            "lawsuits": await db.lawsuits.find({}, {"_id": 0}).to_list(10000),
            "backup_date": datetime.now(timezone.utc).isoformat()
        }
        return data
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Yedekleme hatası: {str(e)}")

@api_router.post("/backup/import-all-data")
async def import_all_data(data: dict):
    """Yedeklenen verileri geri yükle"""
    try:
        # Mevcut verileri temizle (opsiyonel - istenirse)
        # await db.customers.delete_many({})
        # ... diğer koleksiyonlar
        
        # Verileri import et
        if data.get("customers"):
            for item in data["customers"]:
                await db.customers.update_one(
                    {"id": item["id"]}, 
                    {"$set": item}, 
                    upsert=True
                )
        
        if data.get("products"):
            for item in data["products"]:
                await db.products.update_one(
                    {"id": item["id"]}, 
                    {"$set": item}, 
                    upsert=True
                )
        
        if data.get("invoices"):
            for item in data["invoices"]:
                await db.invoices.update_one(
                    {"id": item["id"]}, 
                    {"$set": item}, 
                    upsert=True
                )
        
        if data.get("incomes"):
            for item in data["incomes"]:
                await db.incomes.update_one(
                    {"id": item["id"]}, 
                    {"$set": item}, 
                    upsert=True
                )
        
        if data.get("expenses"):
            for item in data["expenses"]:
                await db.expenses.update_one(
                    {"id": item["id"]}, 
                    {"$set": item}, 
                    upsert=True
                )
        
        if data.get("bank_accounts"):
            for item in data["bank_accounts"]:
                await db.bank_accounts.update_one(
                    {"id": item["id"]}, 
                    {"$set": item}, 
                    upsert=True
                )
        
        if data.get("bank_debts"):
            for item in data["bank_debts"]:
                await db.bank_debts.update_one(
                    {"id": item["id"]}, 
                    {"$set": item}, 
                    upsert=True
                )
        
        if data.get("bank_receivables"):
            for item in data["bank_receivables"]:
                await db.bank_receivables.update_one(
                    {"id": item["id"]}, 
                    {"$set": item}, 
                    upsert=True
                )
        
        if data.get("lawsuits"):
            for item in data["lawsuits"]:
                await db.lawsuits.update_one(
                    {"id": item["id"]}, 
                    {"$set": item}, 
                    upsert=True
                )
        
        return {"message": "Veriler başarıyla geri yüklendi"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Geri yükleme hatası: {str(e)}")

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()