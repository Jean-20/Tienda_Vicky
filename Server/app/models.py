from typing import Annotated, Literal
from uuid import UUID
from pydantic import BaseModel, Field, EmailStr, field_validator
from .cards import DemoCard

Occasion = Literal['fiesta', 'especial', 'elegante', 'casual', 'playa']
Short = Annotated[str, Field(max_length=150)]


class Login(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)

    @field_validator('email', mode='before')
    @classmethod
    def normalize_email(cls, value):
        return value.strip().lower() if isinstance(value, str) else value


class Register(Login):
    name: str = Field(min_length=2, max_length=150)
    password: str = Field(min_length=10, max_length=128)

    @field_validator('name')
    @classmethod
    def clean_name(cls, value):
        if len(value.strip()) < 2:
            raise ValueError('Ingresa tu nombre.')
        return value.strip()


class Preferences(BaseModel):
    size: Literal['', 'XS', 'S', 'M', 'L', 'XL', 'XXL'] = ''
    bottomSize: str = Field(default='', pattern=r'^$|^(XS|S|M|L|XL|XXL|[2-5][0-9])$')
    shoeSize: str = Field(default='', pattern=r'^$|^(2[8-9]|[3-4][0-9]|50)(\.5)?$')
    height: Annotated[float, Field(gt=0, le=250)] | Literal[''] = ''
    weight: Annotated[float, Field(gt=0, le=300)] | Literal[''] = ''
    fit: Literal['', 'Ajustada', 'Relajada', 'Oversize'] = ''
    skin: str = Field(default='', pattern=r'^$|^#[a-fA-F0-9]{6}$')
    tones: list[Literal['Arena & lino', 'Verde pino', 'Negro noche', 'Mostaza ocre', 'Oliva suave', 'Palo de rosa']] = Field(default_factory=list, max_length=6)
    occasions: list[Occasion] = Field(default_factory=list, max_length=5)
    gender: Literal['', 'Mujer', 'Hombre', 'Unisex'] = ''
    budget: Annotated[float, Field(gt=0, le=100000)] | Literal[''] = ''
    address: str = Field(default='', max_length=250)
    city: str = Field(default='', max_length=100)
    phone: str = Field(default='', pattern=r'^$|^[0-9]{9}$')


class CartItem(BaseModel):
    id: str = Field(min_length=1, max_length=100)
    size: str = Field(min_length=1, max_length=20)
    color: str = Field(min_length=1, max_length=30)
    quantity: int = Field(ge=1, le=10, strict=True)


class Delivery(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    phone: str = Field(pattern=r'^[0-9]{9}$')
    address: str = Field(min_length=5, max_length=250)
    city: str = Field(min_length=2, max_length=100)
    department: str = Field(min_length=2, max_length=100)
    reference: str = Field(default='', max_length=250)


class OrderInput(BaseModel):
    items: list[CartItem] = Field(min_length=1, max_length=50)
    delivery: Delivery
    idempotencyKey: UUID
    paymentMethod: Literal['transferencia', 'tarjeta_prueba'] = 'transferencia'
    demoCard: DemoCard | None = None
    savedCardId: UUID | None = None


class FavoriteInput(BaseModel):
    active: bool = Field(strict=True)


class PaymentInput(BaseModel):
    reference: str = Field(min_length=3, max_length=150)


class ChatInput(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    occasion: Occasion | None = None
    conversationId: UUID | None = None
    productId: str | None = Field(default=None, max_length=100)

    @field_validator('message')
    @classmethod
    def nonempty(cls, value):
        if not value.strip():
            raise ValueError('Escribe tu consulta.')
        return value.strip()
