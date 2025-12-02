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

# Fatura Kalemi (Invoice Item) - Gelişmiş
class InvoiceItem(BaseModel):
    product_id: str
    product_name: str
    quantity: float
    unit: str = "Adet"
    unit_price: float
    discount_rate: float = 0  # İskonto oranı %
    discount_amount: float = 0  # İskonto tutarı
    subtotal_before_vat: float  # KDV öncesi tutar
    vat_rate: float  # KDV oranı %
    vat_amount: float  # KDV tutarı
    withholding_rate: float = 0  # Tevkifat oranı %
    withholding_amount: float = 0  # Tevkifat tutarı
    total: float  # Toplam tutar

# Fatura (Invoice) - Profesyonel E-Fatura Sistemi
class Invoice(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    
    # Belge Bilgileri
    document_type: str  # "Fatura", "İrsaliye", "Makbuz", "Bilgi Fişi", "Taşıma Fişi"
    invoice_number: str
    ettn: Optional[str] = None  # E-Fatura ETTN numarası
    invoice_series: str = "A"  # Fatura serisi
    invoice_date: str
    issue_time: str = Field(default_factory=lambda: datetime.now(timezone.utc).strftime('%H:%M:%S'))
    
    # Müşteri Bilgileri
    customer_id: str
    customer_name: str
    customer_tax_office: Optional[str] = None
    customer_tax_number: Optional[str] = None
    customer_address: Optional[str] = None
    customer_city: Optional[str] = None
    customer_country: str = "Türkiye"
    
    # Vade ve Ödeme
    due_date: str
    payment_method: str = "Havale/EFT"  # "Nakit", "Kredi Kartı", "Havale/EFT", "Çek"
    payment_status: str = "Beklemede"  # "Beklemede", "Ödendi", "Gecikmiş", "Kısmi Ödendi"
    paid_amount: float = 0
    
    # Kalemler ve Hesaplamalar
    items: List[dict] = []  # InvoiceItem listesi
    
    # Mali Hesaplamalar
    subtotal_before_discount: float = 0  # İskonto öncesi ara toplam
    total_discount: float = 0  # Toplam iskonto
    subtotal_before_vat: float = 0  # KDV öncesi ara toplam
    
    # KDV Detayları (çoklu KDV oranı desteği)
    vat_breakdown: List[dict] = []  # [{"rate": 18, "base": 1000, "amount": 180}, ...]
    total_vat: float = 0  # Toplam KDV
    
    # Tevkifat/Stopaj
    withholding_rate: float = 0  # Tevkifat oranı %
    total_withholding: float = 0  # Toplam tevkifat
    
    # Nihai Toplam
    grand_total: float = 0  # Genel toplam (KDV dahil)
    payable_total: float = 0  # Ödenecek tutar (tevkifat düşüldükten sonra)
    
    # Durum ve Notlar
    status: str = "Taslak"  # "Taslak", "Onaylandı", "İptal"
    approval_status: str = "Beklemede"  # "Beklemede", "Onaylandı", "Reddedildi"
    notes: Optional[str] = None
    internal_notes: Optional[str] = None  # İç notlar
    
    # Taşıma Bilgileri (Taşıma Fişi için)
    transport_date: Optional[str] = None
    transport_vehicle: Optional[str] = None  # Araç plakası
    transport_driver: Optional[str] = None  # Sürücü
    transport_from: Optional[str] = None  # Nereden
    transport_to: Optional[str] = None  # Nereye
    
    # Sistem Bilgileri
    created_by: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    updated_at: Optional[str] = None

class InvoiceCreate(BaseModel):
    document_type: str = "Fatura"
    customer_id: str
    invoice_date: str
    due_date: str
    payment_method: str = "Havale/EFT"
    items: List[dict]
    withholding_rate: float = 0
    notes: Optional[str] = None
    transport_date: Optional[str] = None
    transport_vehicle: Optional[str] = None
    transport_driver: Optional[str] = None
    transport_from: Optional[str] = None
    transport_to: Optional[str] = None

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

# User (Kullanıcı)
class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    username: str
    email: str
    password_hash: str
    full_name: str
    tc_kimlik_no: str
    telefon: str
    role: str  # "admin", "muhasebe", "saha", "avukat", "on_muhasebe", "genel_sekreter"
    is_active: bool = True
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    created_by: Optional[str] = None

class UserCreate(BaseModel):
    username: str
    email: str
    password: str
    full_name: str
    tc_kimlik_no: str
    telefon: str
    role: str

class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    email: Optional[str] = None
    tc_kimlik_no: Optional[str] = None
    telefon: Optional[str] = None
    role: Optional[str] = None
    is_active: Optional[bool] = None

# ==================== ACCOUNTING MODELS ====================

# Hesap Planı (Chart of Accounts)
class Account(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    account_code: str  # 100, 101, 102, etc.
    account_name: str
    account_type: str  # "Varlıklar", "Yükümlülükler", "Özkaynak", "Gelirler", "Giderler"
    parent_code: Optional[str] = None
    level: int  # 1, 2, 3 (ana hesap, alt hesap, detay)
    is_active: bool = True
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class AccountCreate(BaseModel):
    account_code: str
    account_name: str
    account_type: str
    parent_code: Optional[str] = None
    level: int

# Yevmiye Kaydı (Journal Entry)
class JournalEntry(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    entry_number: str  # Otomatik sıralama
    entry_date: str
    description: str
    reference_type: Optional[str] = None  # "invoice", "payment", "manual", etc.
    reference_id: Optional[str] = None
    lines: List[dict]  # [{"account_code": "100", "debit": 1000, "credit": 0}, ...]
    total_debit: float
    total_credit: float
    created_by: str
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class JournalEntryCreate(BaseModel):
    entry_date: str
    description: str
    reference_type: Optional[str] = None
    reference_id: Optional[str] = None
    lines: List[dict]

# ==================== AUTHENTICATION ====================

@api_router.post("/auth/login", response_model=LoginResponse)
async def login(request: LoginRequest):
    # Find user in database
    user = await db.users.find_one({"username": request.username}, {"_id": 0})
    
    print(f"DEBUG: Login attempt for username: {request.username}")
    print(f"DEBUG: User found: {user is not None}")
    
    if not user:
        print(f"DEBUG: User not found")
        raise HTTPException(status_code=401, detail="Kullanıcı adı veya şifre hatalı")
    
    print(f"DEBUG: User role: {user.get('role')}")
    print(f"DEBUG: User is_active: {user.get('is_active')}")
    
    # Check if user is active
    if not user.get('is_active', True):
        print(f"DEBUG: User not active")
        raise HTTPException(status_code=401, detail="Hesap devre dışı bırakıldı")
    
    # Verify password
    print(f"DEBUG: Password length: {len(request.password)}")
    print(f"DEBUG: Hash length: {len(user.get('password_hash', ''))}")
    password_match = bcrypt.checkpw(request.password.encode('utf-8'), user['password_hash'].encode('utf-8'))
    print(f"DEBUG: Password match: {password_match}")
    
    if not password_match:
        print(f"DEBUG: Password does not match")
        raise HTTPException(status_code=401, detail="Kullanıcı adı veya şifre hatalı")
    
    # Create JWT token with role
    token = jwt.encode(
        {
            "username": user['username'],
            "user_id": user['id'],
            "role": user['role'],
            "exp": datetime.now(timezone.utc).timestamp() + 86400 * 7
        },
        SECRET_KEY,
        algorithm=ALGORITHM
    )
    
    return LoginResponse(token=token, username=user['username'])

# JWT Token Helper
def verify_token(token: str):
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return payload
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token süresi dolmuş")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Geçersiz token")

# Admin Only Decorator
def verify_admin(authorization: str):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token gerekli")
    token = authorization.split(" ")[1]
    payload = verify_token(token)
    if payload.get('role') != 'admin':
        raise HTTPException(status_code=403, detail="Bu işlem için admin yetkisi gerekli")
    return payload

# ==================== USER MANAGEMENT (ADMIN ONLY) ====================

@api_router.post("/users", response_model=User)
async def create_user(user_data: UserCreate, authorization: str = ""):
    """Yeni kullanıcı ekle (Sadece Admin)"""
    admin_payload = verify_admin(authorization)
    
    # Check if username or email already exists
    existing = await db.users.find_one({
        "$or": [
            {"username": user_data.username},
            {"email": user_data.email}
        ]
    })
    if existing:
        raise HTTPException(status_code=400, detail="Kullanıcı adı veya email zaten kullanılıyor")
    
    # Validate role
    valid_roles = ['admin', 'muhasebe', 'saha', 'avukat', 'on_muhasebe', 'genel_sekreter']
    if user_data.role not in valid_roles:
        raise HTTPException(status_code=400, detail=f"Geçersiz rol. Rol şunlardan biri olmalı: {', '.join(valid_roles)}")
    
    # Hash password
    password_hash = bcrypt.hashpw(user_data.password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
    
    # Create user
    user = User(
        username=user_data.username,
        email=user_data.email,
        password_hash=password_hash,
        full_name=user_data.full_name,
        role=user_data.role,
        created_by=admin_payload['username']
    )
    
    await db.users.insert_one(user.model_dump())
    
    # Don't return password hash
    user_dict = user.model_dump()
    user_dict.pop('password_hash', None)
    return User(**user_dict)

@api_router.get("/users")
async def get_users(authorization: str = ""):
    """Tüm kullanıcıları listele (Sadece Admin)"""
    verify_admin(authorization)
    
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(1000)
    return users

@api_router.get("/users/{user_id}")
async def get_user(user_id: str, authorization: str = ""):
    """Kullanıcı detayı (Sadece Admin)"""
    verify_admin(authorization)
    
    user = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı")
    return user

@api_router.put("/users/{user_id}")
async def update_user(user_id: str, user_update: UserUpdate, authorization: str = ""):
    """Kullanıcı güncelle (Sadece Admin)"""
    verify_admin(authorization)
    
    update_data = {k: v for k, v in user_update.model_dump().items() if v is not None}
    
    if not update_data:
        raise HTTPException(status_code=400, detail="Güncellenecek veri yok")
    
    result = await db.users.find_one_and_update(
        {"id": user_id},
        {"$set": update_data},
        return_document=True
    )
    
    if not result:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı")
    
    result.pop('password_hash', None)
    result.pop('_id', None)
    return result

@api_router.delete("/users/{user_id}")
async def delete_user(user_id: str, authorization: str = ""):
    """Kullanıcı sil (Sadece Admin)"""
    admin_payload = verify_admin(authorization)
    
    # Prevent deleting self
    if user_id == admin_payload.get('user_id'):
        raise HTTPException(status_code=400, detail="Kendi hesabınızı silemezsiniz")
    
    result = await db.users.delete_one({"id": user_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı")
    
    return {"message": "Kullanıcı silindi"}

@api_router.get("/auth/me")
async def get_current_user(authorization: str = ""):
    """Mevcut kullanıcı bilgisi"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token gerekli")
    
    token = authorization.split(" ")[1]
    payload = verify_token(token)
    
    user = await db.users.find_one({"id": payload['user_id']}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı")
    
    return user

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
    
    # Create PDF in memory
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=20*mm, leftMargin=20*mm, topMargin=15*mm, bottomMargin=15*mm)
    
    # Styles
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle('CustomTitle', parent=styles['Heading1'], fontSize=24, textColor=colors.HexColor('#ea580c'), alignment=TA_CENTER, spaceAfter=12)
    header_style = ParagraphStyle('Header', parent=styles['Heading2'], fontSize=14, textColor=colors.white, backColor=colors.HexColor('#f97316'), alignment=TA_LEFT, spaceAfter=6)
    normal_style = styles["Normal"]
    
    # Format currency
    def format_currency(amount):
        return f"₺{amount:,.2f}".replace(",", ".")
    
    # Build PDF content
    story = []
    
    # Header - Company Info
    header_data = [[
        Paragraph("<b>E.P.A Lojistik ve İlaç Taşıma</b><br/>Folkart Towers A Blok Kat:23 No:2301 Bayraklı/İzmir<br/>Tel: +90 312 123 45 67 | Email: info@epalojistik.com<br/>Vergi Dairesi: Çankaya VD | Vergi No: 1234567890", normal_style)
    ]]
    header_table = Table(header_data, colWidths=[170*mm])
    header_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#f97316')),
        ('TEXTCOLOR', (0, 0), (-1, -1), colors.white),
        ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
        ('FONTNAME', (0, 0), (-1, -1), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 10),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 12),
        ('TOPPADDING', (0, 0), (-1, -1), 12),
    ]))
    story.append(header_table)
    story.append(Spacer(1, 10*mm))
    
    # Title
    story.append(Paragraph("FATURA", title_style))
    story.append(Spacer(1, 8*mm))
    
    # Customer and Invoice Details
    details_data = [
        [
            Paragraph("<b>Müşteri Bilgileri</b>", normal_style),
            Paragraph("<b>Fatura Bilgileri</b>", normal_style)
        ],
        [
            Paragraph(f"<b>Firma:</b> {customer['name']}<br/><b>Adres:</b> {customer.get('address', '-')}<br/><b>Telefon:</b> {customer.get('phone', '-')}<br/><b>Vergi Dairesi:</b> {customer.get('tax_office', '-')}<br/><b>Vergi No:</b> {customer.get('tax_number', '-')}", normal_style),
            Paragraph(f"<b>Fatura No:</b> {invoice['invoice_number']}<br/><b>Tarih:</b> {invoice['invoice_date']}<br/><b>Vade Tarihi:</b> {invoice['due_date']}<br/><b>Durum:</b> {invoice['status']}", normal_style)
        ]
    ]
    details_table = Table(details_data, colWidths=[85*mm, 85*mm])
    details_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#fff7ed')),
        ('BACKGROUND', (0, 1), (-1, -1), colors.white),
        ('BOX', (0, 0), (-1, -1), 2, colors.HexColor('#f97316')),
        ('INNERGRID', (0, 0), (-1, -1), 1, colors.HexColor('#fed7aa')),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('LEFTPADDING', (0, 0), (-1, -1), 10),
        ('RIGHTPADDING', (0, 0), (-1, -1), 10),
        ('TOPPADDING', (0, 0), (-1, -1), 8),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 8),
    ]))
    story.append(details_table)
    story.append(Spacer(1, 8*mm))
    
    # Items Table
    items_data = [['Ürün/Hizmet', 'Miktar', 'Birim Fiyat', 'Toplam']]
    for item in invoice['items']:
        items_data.append([
            item['product_name'],
            str(item['quantity']),
            format_currency(item['unit_price']),
            format_currency(item['subtotal'])
        ])
    
    items_table = Table(items_data, colWidths=[85*mm, 28*mm, 28*mm, 29*mm])
    items_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#ea580c')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('ALIGN', (0, 0), (-1, 0), 'LEFT'),
        ('ALIGN', (1, 1), (-1, -1), 'RIGHT'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 10),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 8),
        ('TOPPADDING', (0, 0), (-1, 0), 8),
        ('BACKGROUND', (0, 1), (-1, -1), colors.white),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#fed7aa')),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#fff7ed')]),
    ]))
    story.append(items_table)
    story.append(Spacer(1, 8*mm))
    
    # Totals
    totals_data = [
        ['Ara Toplam:', format_currency(invoice['subtotal'])],
        [f'KDV ({invoice["vat_rate"]}%):', format_currency(invoice['vat_amount'])],
        ['', '']
    ]
    totals_table = Table(totals_data, colWidths=[50*mm, 50*mm])
    totals_table.setStyle(TableStyle([
        ('ALIGN', (0, 0), (-1, -1), 'RIGHT'),
        ('FONTSIZE', (0, 0), (-1, 1), 10),
        ('BOTTOMPADDING', (0, 0), (-1, 1), 4),
        ('TOPPADDING', (0, 0), (-1, 1), 4),
    ]))
    
    grand_total_data = [['GENEL TOPLAM:', format_currency(invoice['total_amount'])]]
    grand_total_table = Table(grand_total_data, colWidths=[50*mm, 50*mm])
    grand_total_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#ea580c')),
        ('TEXTCOLOR', (0, 0), (-1, -1), colors.white),
        ('ALIGN', (0, 0), (-1, -1), 'RIGHT'),
        ('FONTNAME', (0, 0), (-1, -1), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 12),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 8),
        ('TOPPADDING', (0, 0), (-1, -1), 8),
    ]))
    
    # Align totals to right
    totals_container = Table([[totals_table], [grand_total_table]], colWidths=[100*mm])
    totals_container.setStyle(TableStyle([
        ('ALIGN', (0, 0), (-1, -1), 'RIGHT'),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
    ]))
    
    story.append(totals_container)
    story.append(Spacer(1, 15*mm))
    
    # Footer
    footer_text = Paragraph("<para align=center>Bu fatura elektronik ortamda oluşturulmuştur.<br/>E.P.A Lojistik ve İlaç Taşıma - © 2025</para>", normal_style)
    story.append(footer_text)
    
    # Build PDF
    doc.build(story)
    pdf_bytes = buffer.getvalue()
    buffer.close()
    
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
    
    # Create PDF in memory
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=20*mm, leftMargin=20*mm, topMargin=15*mm, bottomMargin=15*mm)
    
    # Styles
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle('CustomTitle', parent=styles['Heading1'], fontSize=20, textColor=colors.HexColor('#7f1d1d'), alignment=TA_CENTER, spaceAfter=12)
    header_style = ParagraphStyle('Header', parent=styles['Normal'], fontSize=12, textColor=colors.white, alignment=TA_CENTER)
    normal_style = styles["Normal"]
    
    # Format currency
    def format_currency(amount):
        return f"₺{amount:,.2f}".replace(",", ".")
    
    story = []
    
    # Header
    header_data = [[
        Paragraph("<b>T.C. ZİRAAT BANKASI A.Ş.</b><br/>Türkiye'nin Bankası<br/><b>Belge No:</b> İTYM 2025/865 E., 2025/1247 K.<br/><b>Tarih:</b> 24 Kasım 2025", header_style)
    ]]
    header_table = Table(header_data, colWidths=[170*mm])
    header_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#b91c1c')),
        ('TEXTCOLOR', (0, 0), (-1, -1), colors.white),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTNAME', (0, 0), (-1, -1), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 11),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 12),
        ('TOPPADDING', (0, 0), (-1, -1), 12),
    ]))
    story.append(header_table)
    story.append(Spacer(1, 10*mm))
    
    # Title
    story.append(Paragraph("⚖️ ÖDEME PLANI", title_style))
    story.append(Paragraph("İdari Tam Yargı Mahkemesi Kararı Gereği", ParagraphStyle('Subtitle', parent=normal_style, alignment=TA_CENTER, textColor=colors.HexColor('#991b1b'), fontSize=11)))
    story.append(Paragraph("<b>ANKARA 3. İDARİ TAM YARGI MAHKEMESİ</b>", ParagraphStyle('Court', parent=normal_style, alignment=TA_CENTER, textColor=colors.HexColor('#7f1d1d'), fontSize=12)))
    story.append(Paragraph("Karar Tarihi: 24.11.2025 | Karar No: 2025/1247", ParagraphStyle('Decision', parent=normal_style, alignment=TA_CENTER, fontSize=10)))
    story.append(Spacer(1, 8*mm))
    
    # Company Info Box
    company_data = [[Paragraph("<b>ALACAKLI ŞİRKET BİLGİLERİ</b>", normal_style)], 
                    [Paragraph("<b>E.P.A LOJİSTİK VE İLAÇ TAŞIMA</b><br/>Folkart Towers A Blok Kat:23 No:2301 Bayraklı/İzmir<br/>Vergi Dairesi: Çankaya Vergi Dairesi | Vergi No: 1234567890<br/><b>Yetkili:</b> Eren ATEŞ - Yönetici", normal_style)]]
    company_table = Table(company_data, colWidths=[170*mm])
    company_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#fef2f2')),
        ('BACKGROUND', (0, 1), (-1, -1), colors.white),
        ('BOX', (0, 0), (-1, -1), 3, colors.HexColor('#b91c1c')),
        ('INNERGRID', (0, 0), (-1, -1), 1, colors.HexColor('#b91c1c')),
        ('LEFTPADDING', (0, 0), (-1, -1), 10),
        ('RIGHTPADDING', (0, 0), (-1, -1), 10),
        ('TOPPADDING', (0, 0), (-1, -1), 8),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 8),
    ]))
    story.append(company_table)
    story.append(Spacer(1, 6*mm))
    
    # Total Amount Box
    amount_data = [[Paragraph(f"<para align=center><b>TOPLAM ALACAK TUTARI</b><br/><font size=16>{format_currency(172400252.32)}</font></para>", normal_style)]]
    amount_table = Table(amount_data, colWidths=[170*mm])
    amount_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#059669')),
        ('TEXTCOLOR', (0, 0), (-1, -1), colors.white),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTNAME', (0, 0), (-1, -1), 'Helvetica-Bold'),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 15),
        ('TOPPADDING', (0, 0), (-1, -1), 15),
    ]))
    story.append(amount_table)
    story.append(Spacer(1, 6*mm))
    
    # Installment Plan Table
    installments_data = [
        ['Taksit No', 'Tutar', 'Vade Tarihi', 'IBAN'],
        ['1. TAKSİT', format_currency(43100063.08), '30.12.2025', 'TR98 0001 0012 3456 7890 1234 56'],
        ['2. TAKSİT', format_currency(43100063.08), '30.01.2026', 'TR98 0001 0012 3456 7890 1234 56'],
        ['3. TAKSİT', format_currency(43100063.08), '28.02.2026', 'TR98 0001 0012 3456 7890 1234 56'],
        ['4. TAKSİT', format_currency(43100063.08), '30.03.2026', 'TR98 0001 0012 3456 7890 1234 56'],
    ]
    installments_table = Table(installments_data, colWidths=[30*mm, 40*mm, 30*mm, 70*mm])
    installments_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#b91c1c')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('ALIGN', (0, 0), (-1, 0), 'LEFT'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 10),
        ('BACKGROUND', (0, 1), (-1, -1), colors.white),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#fef2f2')]),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#fecaca')),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 8),
        ('TOPPADDING', (0, 0), (-1, -1), 8),
    ]))
    story.append(installments_table)
    story.append(Spacer(1, 6*mm))
    
    # Warning Box
    warning_data = [[Paragraph("<b>⚠️ MAHKEME KARARI - İCRA EMRİ</b><br/>İşbu ödeme planı, Ankara 3. İdari Tam Yargı Mahkemesi'nin 24.11.2025 tarih ve 2025/1247 sayılı kararı ile EMREDİLMİŞTİR. Karar kesinleşmiş olup, taraflarca derhal uygulanması zorunludur. 2577 sayılı Kanun'un 28. maddesi gereğince bu karara karşı temyiz yolu kapalıdır.", normal_style)]]
    warning_table = Table(warning_data, colWidths=[170*mm])
    warning_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#fef3c7')),
        ('LEFTPADDING', (0, 0), (-1, -1), 10),
        ('RIGHTPADDING', (0, 0), (-1, -1), 10),
        ('TOPPADDING', (0, 0), (-1, -1), 10),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 10),
        ('BOX', (0, 0), (-1, -1), 4, colors.HexColor('#f59e0b')),
    ]))
    story.append(warning_table)
    story.append(Spacer(1, 6*mm))
    
    # Legal Basis
    legal_data = [[Paragraph("<b>HUKUKİ DAYANAK</b>", normal_style)],
                  [Paragraph("• 2577 sayılı İdari Yargılama Usulü Kanunu<br/>• 6100 sayılı Hukuk Muhakemeleri Kanunu<br/>• 2004 sayılı İcra ve İflas Kanunu (md. 349)<br/>• Mahkeme kararı kesin ve bağlayıcıdır<br/>• Vade tarihinde ödenmemesi halinde %20 yasal faiz tahakkuk edecektir", normal_style)]]
    legal_table = Table(legal_data, colWidths=[170*mm])
    legal_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#fef2f2')),
        ('BOX', (0, 0), (-1, -1), 2, colors.HexColor('#b91c1c')),
        ('INNERGRID', (0, 0), (-1, -1), 1, colors.HexColor('#b91c1c')),
        ('LEFTPADDING', (0, 0), (-1, -1), 10),
        ('TOPPADDING', (0, 0), (-1, -1), 8),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 8),
    ]))
    story.append(legal_table)
    story.append(Spacer(1, 8*mm))
    
    # Stamp Area
    stamp_data = [[Paragraph("<para align=center><b>MAHKEME ONAYI</b><br/><br/>★ T.C. ★<br/>ANKARA 3. İDARİ TAM YARGI MAHKEMESİ<br/><i>Hakim: Murat TUFAN</i><br/><br/>Tarih: 24.11.2025</para>", normal_style)]]
    stamp_table = Table(stamp_data, colWidths=[170*mm])
    stamp_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#fef2f2')),
        ('BOX', (0, 0), (-1, -1), 2, colors.HexColor('#b91c1c')),
        ('LINESTYLE', (0, 0), (-1, -1), 'DASHED'),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('TOPPADDING', (0, 0), (-1, -1), 15),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 15),
    ]))
    story.append(stamp_table)
    story.append(Spacer(1, 8*mm))
    
    # Footer
    footer_text = Paragraph(f"<para align=center><b>Bu belge Ankara 3. İdari Tam Yargı Mahkemesi kararı ile EMREDİLMİŞTİR.</b><br/>Elektronik ortamda oluşturulmuştur ve yasal olarak geçerlidir.<br/>Belge Oluşturma Tarihi: {datetime.now(timezone.utc).strftime('%d.%m.%Y')}<br/>T.C. Ziraat Bankası A.Ş. - Ankara 3. İdari Tam Yargı Mahkemesi Kararı</para>", ParagraphStyle('Footer', parent=normal_style, fontSize=8, textColor=colors.gray))
    story.append(footer_text)
    
    # Build PDF
    doc.build(story)
    pdf_bytes = buffer.getvalue()
    buffer.close()
    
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

@api_router.post("/seed/admin-user")
async def seed_admin_user():
    """İlk admin kullanıcısını oluştur veya güncelle"""
    # Delete existing admin if exists
    await db.users.delete_one({"username": "epasoft"})
    
    # Create admin user
    password_hash = bcrypt.hashpw("Asedasw312.".encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
    admin_user = User(
        username="epasoft",
        email="eren.ates@epalojistik.com",
        password_hash=password_hash,
        full_name="Eren ATEŞ",
        tc_kimlik_no="22504437298",
        telefon="+90 532 123 45 67",
        role="admin",
        is_active=True
    )
    
    await db.users.insert_one(admin_user.model_dump())
    return {"message": "Admin kullanıcısı oluşturuldu", "username": "epasoft"}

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

# ==================== ACCOUNTING - HESAP PLANI (CHART OF ACCOUNTS) ====================

@api_router.post("/seed/chart-of-accounts")
async def seed_chart_of_accounts():
    """Türk Tek Düzen Hesap Planını oluştur"""
    existing = await db.accounts.count_documents({})
    if existing > 0:
        return {"message": "Hesap planı zaten mevcut", "count": existing}
    
    # Tek Düzen Hesap Planı - Ana Hesaplar
    accounts = [
        # 1. DÖNEN VARLIKLAR (100-199)
        {"account_code": "100", "account_name": "Kasa", "account_type": "Varlıklar", "parent_code": None, "level": 1},
        {"account_code": "102", "account_name": "Bankalar", "account_type": "Varlıklar", "parent_code": None, "level": 1},
        {"account_code": "120", "account_name": "Alıcılar", "account_type": "Varlıklar", "parent_code": None, "level": 1},
        {"account_code": "121", "account_name": "Alacak Senetleri", "account_type": "Varlıklar", "parent_code": None, "level": 1},
        {"account_code": "131", "account_name": "Diğer Ticari Alacaklar", "account_type": "Varlıklar", "parent_code": None, "level": 1},
        {"account_code": "153", "account_name": "Ticari Mallar", "account_type": "Varlıklar", "parent_code": None, "level": 1},
        {"account_code": "191", "account_name": "İndirilecek KDV", "account_type": "Varlıklar", "parent_code": None, "level": 1},
        
        # 2. DURAN VARLIKLAR (200-299)
        {"account_code": "250", "account_name": "Arazi ve Arsalar", "account_type": "Varlıklar", "parent_code": None, "level": 1},
        {"account_code": "251", "account_name": "Yeraltı ve Yerüstü Düzenleri", "account_type": "Varlıklar", "parent_code": None, "level": 1},
        {"account_code": "252", "account_name": "Binalar", "account_type": "Varlıklar", "parent_code": None, "level": 1},
        {"account_code": "253", "account_name": "Tesis, Makine ve Cihazlar", "account_type": "Varlıklar", "parent_code": None, "level": 1},
        {"account_code": "254", "account_name": "Taşıtlar", "account_type": "Varlıklar", "parent_code": None, "level": 1},
        {"account_code": "255", "account_name": "Demirbaşlar", "account_type": "Varlıklar", "parent_code": None, "level": 1},
        {"account_code": "257", "account_name": "Diğer Maddi Duran Varlıklar", "account_type": "Varlıklar", "parent_code": None, "level": 1},
        
        # 3. KISA VADELİ YABANCI KAYNAKLAR (300-399)
        {"account_code": "300", "account_name": "Banka Kredileri", "account_type": "Yükümlülükler", "parent_code": None, "level": 1},
        {"account_code": "320", "account_name": "Satıcılar", "account_type": "Yükümlülükler", "parent_code": None, "level": 1},
        {"account_code": "321", "account_name": "Borç Senetleri", "account_type": "Yükümlülükler", "parent_code": None, "level": 1},
        {"account_code": "331", "account_name": "Diğer Ticari Borçlar", "account_type": "Yükümlülükler", "parent_code": None, "level": 1},
        {"account_code": "360", "account_name": "Ödenecek Vergi ve Fonlar", "account_type": "Yükümlülükler", "parent_code": None, "level": 1},
        {"account_code": "361", "account_name": "Ödenecek Sosyal Güvenlik Kesintileri", "account_type": "Yükümlülükler", "parent_code": None, "level": 1},
        {"account_code": "391", "account_name": "Hesaplanan KDV", "account_type": "Yükümlülükler", "parent_code": None, "level": 1},
        
        # 4. UZUN VADELİ YABANCI KAYNAKLAR (400-499)
        {"account_code": "400", "account_name": "Uzun Vadeli Banka Kredileri", "account_type": "Yükümlülükler", "parent_code": None, "level": 1},
        
        # 5. ÖZKAYNAKLAR (500-599)
        {"account_code": "500", "account_name": "Sermaye", "account_type": "Özkaynak", "parent_code": None, "level": 1},
        {"account_code": "540", "account_name": "Yasal Yedekler", "account_type": "Özkaynak", "parent_code": None, "level": 1},
        {"account_code": "570", "account_name": "Geçmiş Yıl Karları", "account_type": "Özkaynak", "parent_code": None, "level": 1},
        {"account_code": "580", "account_name": "Geçmiş Yıl Zararları", "account_type": "Özkaynak", "parent_code": None, "level": 1},
        {"account_code": "590", "account_name": "Dönem Net Karı", "account_type": "Özkaynak", "parent_code": None, "level": 1},
        {"account_code": "591", "account_name": "Dönem Net Zararı", "account_type": "Özkaynak", "parent_code": None, "level": 1},
        
        # 6. GELİR HESAPLARI (600-699)
        {"account_code": "600", "account_name": "Yurt İçi Satışlar", "account_type": "Gelirler", "parent_code": None, "level": 1},
        {"account_code": "601", "account_name": "Yurt Dışı Satışlar", "account_type": "Gelirler", "parent_code": None, "level": 1},
        {"account_code": "610", "account_name": "Hizmet Satışları", "account_type": "Gelirler", "parent_code": None, "level": 1},
        {"account_code": "646", "account_name": "Konusu Kalmayan Karşılıklar", "account_type": "Gelirler", "parent_code": None, "level": 1},
        {"account_code": "649", "account_name": "Diğer Olağan Gelir ve Karlar", "account_type": "Gelirler", "parent_code": None, "level": 1},
        
        # 7. GİDER HESAPLARI (700-799)
        {"account_code": "710", "account_name": "Direkt İlk Madde ve Malzeme Giderleri", "account_type": "Giderler", "parent_code": None, "level": 1},
        {"account_code": "720", "account_name": "Direkt İşçilik Giderleri", "account_type": "Giderler", "parent_code": None, "level": 1},
        {"account_code": "730", "account_name": "Genel Üretim Giderleri", "account_type": "Giderler", "parent_code": None, "level": 1},
        {"account_code": "750", "account_name": "Araştırma ve Geliştirme Giderleri", "account_type": "Giderler", "parent_code": None, "level": 1},
        {"account_code": "760", "account_name": "Pazarlama Satış ve Dağıtım Giderleri", "account_type": "Giderler", "parent_code": None, "level": 1},
        {"account_code": "770", "account_name": "Genel Yönetim Giderleri", "account_type": "Giderler", "parent_code": None, "level": 1},
        {"account_code": "780", "account_name": "Finansman Giderleri", "account_type": "Giderler", "parent_code": None, "level": 1},
    ]
    
    for acc_data in accounts:
        acc = Account(**acc_data)
        await db.accounts.insert_one(acc.model_dump())
    
    return {"message": "Hesap planı oluşturuldu", "count": len(accounts)}

@api_router.get("/accounts")
async def get_accounts():
    """Tüm hesapları listele"""
    accounts = await db.accounts.find({}, {"_id": 0}).sort("account_code", 1).to_list(10000)
    return accounts

@api_router.post("/accounts", response_model=Account)
async def create_account(account_data: AccountCreate):
    """Yeni hesap ekle"""
    # Check if account code exists
    existing = await db.accounts.find_one({"account_code": account_data.account_code})
    if existing:
        raise HTTPException(status_code=400, detail="Bu hesap kodu zaten mevcut")
    
    account = Account(**account_data.model_dump())
    await db.accounts.insert_one(account.model_dump())
    return account

@api_router.get("/accounts/{account_code}")
async def get_account(account_code: str):
    """Hesap detayı"""
    account = await db.accounts.find_one({"account_code": account_code}, {"_id": 0})
    if not account:
        raise HTTPException(status_code=404, detail="Hesap bulunamadı")
    return account

# ==================== JOURNAL ENTRIES (YEVMİYE KAYITLARI) ====================

@api_router.post("/journal-entries", response_model=JournalEntry)
async def create_journal_entry(entry_data: JournalEntryCreate, authorization: str = ""):
    """Yeni yevmiye kaydı oluştur"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token gerekli")
    
    token = authorization.split(" ")[1]
    payload = verify_token(token)
    
    # Validate balanced entry
    total_debit = sum([line.get('debit', 0) for line in entry_data.lines])
    total_credit = sum([line.get('credit', 0) for line in entry_data.lines])
    
    if abs(total_debit - total_credit) > 0.01:  # Allow small rounding differences
        raise HTTPException(status_code=400, detail=f"Borç ({total_debit}) ve Alacak ({total_credit}) eşit olmalı")
    
    # Generate entry number
    count = await db.journal_entries.count_documents({})
    entry_number = f"YEV-{datetime.now().year}-{count + 1:05d}"
    
    entry = JournalEntry(
        entry_number=entry_number,
        entry_date=entry_data.entry_date,
        description=entry_data.description,
        reference_type=entry_data.reference_type,
        reference_id=entry_data.reference_id,
        lines=entry_data.lines,
        total_debit=total_debit,
        total_credit=total_credit,
        created_by=payload['username']
    )
    
    await db.journal_entries.insert_one(entry.model_dump())
    return entry

@api_router.get("/journal-entries")
async def get_journal_entries(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    limit: int = 100
):
    """Yevmiye kayıtlarını listele"""
    query = {}
    
    if start_date:
        query['entry_date'] = {'$gte': start_date}
    if end_date:
        if 'entry_date' in query:
            query['entry_date']['$lte'] = end_date
        else:
            query['entry_date'] = {'$lte': end_date}
    
    entries = await db.journal_entries.find(query, {"_id": 0}).sort("entry_date", -1).limit(limit).to_list(limit)
    return entries

@api_router.get("/journal-entries/{entry_id}")
async def get_journal_entry(entry_id: str):
    """Yevmiye kaydı detayı"""
    entry = await db.journal_entries.find_one({"id": entry_id}, {"_id": 0})
    if not entry:
        raise HTTPException(status_code=404, detail="Kayıt bulunamadı")
    return entry

# ==================== REPORTS (RAPORLAR) ====================

@api_router.get("/reports/trial-balance")
async def get_trial_balance(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None
):
    """Mizan raporu"""
    # Get all journal entries within date range
    query = {}
    if start_date:
        query['entry_date'] = {'$gte': start_date}
    if end_date:
        if 'entry_date' in query:
            query['entry_date']['$lte'] = end_date
        else:
            query['entry_date'] = {'$lte': end_date}
    
    entries = await db.journal_entries.find(query, {"_id": 0}).to_list(10000)
    
    # Calculate balance for each account
    account_balances = {}
    
    for entry in entries:
        for line in entry['lines']:
            account_code = line['account_code']
            debit = line.get('debit', 0)
            credit = line.get('credit', 0)
            
            if account_code not in account_balances:
                account_balances[account_code] = {
                    'account_code': account_code,
                    'total_debit': 0,
                    'total_credit': 0,
                    'balance': 0
                }
            
            account_balances[account_code]['total_debit'] += debit
            account_balances[account_code]['total_credit'] += credit
            account_balances[account_code]['balance'] = (
                account_balances[account_code]['total_debit'] - 
                account_balances[account_code]['total_credit']
            )
    
    # Get account names
    accounts = await db.accounts.find({}, {"_id": 0}).to_list(10000)
    account_map = {acc['account_code']: acc['account_name'] for acc in accounts}
    
    # Add account names to balances
    result = []
    for code, balance in account_balances.items():
        balance['account_name'] = account_map.get(code, 'Bilinmeyen Hesap')
        result.append(balance)
    
    # Sort by account code
    result.sort(key=lambda x: x['account_code'])
    
    return result

@api_router.get("/reports/balance-sheet")
async def get_balance_sheet(date: Optional[str] = None):
    """Bilanço raporu"""
    # Get trial balance up to date
    trial_balance = await get_trial_balance(end_date=date)
    
    assets = []
    liabilities = []
    equity = []
    
    # Get account types
    accounts = await db.accounts.find({}, {"_id": 0}).to_list(10000)
    account_types = {acc['account_code']: acc['account_type'] for acc in accounts}
    
    for item in trial_balance:
        account_type = account_types.get(item['account_code'], '')
        
        if account_type == 'Varlıklar':
            assets.append(item)
        elif account_type == 'Yükümlülükler':
            liabilities.append(item)
        elif account_type == 'Özkaynak':
            equity.append(item)
    
    total_assets = sum([item['balance'] for item in assets])
    total_liabilities = sum([abs(item['balance']) for item in liabilities])
    total_equity = sum([abs(item['balance']) for item in equity])
    
    return {
        "assets": assets,
        "liabilities": liabilities,
        "equity": equity,
        "total_assets": total_assets,
        "total_liabilities": total_liabilities,
        "total_equity": total_equity,
        "balance_check": abs(total_assets - (total_liabilities + total_equity)) < 0.01
    }

@api_router.get("/reports/income-statement")
async def get_income_statement(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None
):
    """Gelir tablosu"""
    # Get trial balance for period
    trial_balance = await get_trial_balance(start_date=start_date, end_date=end_date)
    
    revenues = []
    expenses = []
    
    # Get account types
    accounts = await db.accounts.find({}, {"_id": 0}).to_list(10000)
    account_types = {acc['account_code']: acc['account_type'] for acc in accounts}
    
    for item in trial_balance:
        account_type = account_types.get(item['account_code'], '')
        
        if account_type == 'Gelirler':
            revenues.append(item)
        elif account_type == 'Giderler':
            expenses.append(item)
    
    total_revenues = sum([abs(item['balance']) for item in revenues])
    total_expenses = sum([item['balance'] for item in expenses])
    net_income = total_revenues - total_expenses
    
    return {
        "revenues": revenues,
        "expenses": expenses,
        "total_revenues": total_revenues,
        "total_expenses": total_expenses,
        "net_income": net_income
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