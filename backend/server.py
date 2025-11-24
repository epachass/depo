from fastapi import FastAPI, APIRouter, HTTPException, UploadFile, File, Form
from fastapi.responses import FileResponse, StreamingResponse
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