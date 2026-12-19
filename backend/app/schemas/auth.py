from pydantic import BaseModel, Field
from typing import Optional, List

class UserLogin(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(max_length=200)

class UserCreate(BaseModel):
    email: str
    password: str
    full_name: str
    role: str = "citizen"

class UserResponse(BaseModel):
    id: str
    email: str
    full_name: str
    role: str
    mobile_number: Optional[str] = None
    badge_number: Optional[str] = None
    department: Optional[str] = None
    designation: Optional[str] = None
    specialization: Optional[str] = None
    language: Optional[str] = None
    permissions: List[str] = []
    assigned_cases_count: Optional[int] = 0
    assigned_cases: Optional[List[dict]] = []
    is_active: bool
    created_at: Optional[str] = None
    last_login: Optional[str] = None

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse

class DemoAccountInfo(BaseModel):
    id: str
    title: str
    role: str
    email: str
    description: str
    portal_path: str
