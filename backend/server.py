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

# Gelir (Income)
class Income(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    description: str
    amount: float
    category: str  # "Ödeme", "Fatura", "Diğer"
    date: str
    notes: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class IncomeCreate(BaseModel):
    description: str
    amount: float
    category: str
    date: str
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
    doc = receivable_obj.model_dump()
    await db.bank_receivables.insert_one(doc)
    return receivable_obj

@api_router.get("/bank-receivables", response_model=List[BankReceivable])
async def get_bank_receivables():
    receivables = await db.bank_receivables.find({}, {"_id": 0}).to_list(10000)
    return receivables

@api_router.put("/bank-receivables/{receivable_id}", response_model=BankReceivable)
async def update_bank_receivable(receivable_id: str, receivable: BankReceivableCreate):
    result = await db.bank_receivables.find_one_and_update(
        {"id": receivable_id},
        {"$set": receivable.model_dump()},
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