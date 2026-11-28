"""Integration smoke against the isolated validation branch only."""
import certifi
import os
from uuid import uuid4
from dotenv import dotenv_values
import psycopg
from psycopg.rows import dict_row
from fastapi.testclient import TestClient
from manage import migrate
from app.main import create_app

url = dotenv_values('.env.test')['TEST_DATABASE_URL']
with psycopg.connect(url, row_factory=dict_row, sslrootcert=certifi.where()) as conn:
    migrate(conn)
with TestClient(create_app(database_url=url)) as client:
    client.headers['Origin'] = 'http://localhost:5173'
    def call(method, path, payload=None, status=200):
        response = client.request(method, '/api'+path, json=payload)
        assert response.status_code == status, (path, response.status_code, response.text)
        return response.json()
    call('GET', '/health')
    data={'name':'Prueba Python','email':f'qa-{uuid4().hex}@example.com','password':'Password123456!'}
    call('POST','/auth/register',data,201)
    call('PUT','/preferences',{'size':'S','bottomSize':'S','shoeSize':'40','gender':'Hombre'})
    assert call('GET','/preferences')['preferences']['shoeSize']=='40'
    faq=call('POST','/chat',{'message':'Cuál es el horario?'})
    assert '9' in faq['text']
    answer=call('POST','/chat',{'message':'Quiero un look casual','conversationId':faq['conversationId']})
    assert answer['occasion']=='casual'
    item={'id':'camisa-lino','size':'S','color':'Blanco','quantity':1}
    call('PUT','/cart',[item])
    payload={'items':[item],'idempotencyKey':str(uuid4()),'delivery':{'name':'Prueba Python','email':data['email'],'phone':'999999999','address':'Calle prueba 123','city':'Lima','department':'Lima'}}
    order=call('POST','/orders',payload,201)['order']
    assert call('POST','/orders',payload,201)['order']['id']==order['id']
    call('POST',f"/orders/{order['id']}/cancel",{})
    call('POST','/auth/logout',{})
    call('GET','/auth/me',status=401)
    call('POST','/auth/login',data)
print('Python integration: auth, preferences, FAQ, outfits, cart, checkout, idempotency, cancellation OK')
