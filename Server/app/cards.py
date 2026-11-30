"""Non-chargeable demonstration cards; PAN and CVV are never API inputs."""
from datetime import datetime, timezone
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator


class DemoCard(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    token: Literal['demo_visa_4242']
    last4: str = Field(default='4242', pattern=r'^[0-9]{4}$')
    holder: str = Field(min_length=2, max_length=100)
    month: int = Field(ge=1, le=12, strict=True)
    year: int = Field(ge=2026, le=2100, strict=True)

    @model_validator(mode='after')
    def not_expired(self):
        now = datetime.now(timezone.utc)
        if (self.year, self.month) < (now.year, now.month):
            raise ValueError('La fecha de vencimiento ya pasó.')
        return self


def card_view(row):
    return {'id': str(row['id']), 'holder': row['titular'], 'brand': row['marca'],
            'last4': row['ultimos_cuatro'], 'month': row['mes'], 'year': row['anio'], 'mode': 'demo'}
