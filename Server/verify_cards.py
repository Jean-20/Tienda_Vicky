"""Exercise demo-card isolation on the validation branch, never main."""
from uuid import uuid4
from datetime import datetime, timezone
import certifi
import psycopg
from psycopg.rows import dict_row
from dotenv import dotenv_values
from fastapi.testclient import TestClient
from app.main import create_app
from manage import migrate

url = dotenv_values('.env.test')['TEST_DATABASE_URL']
with psycopg.connect(url, sslrootcert=certifi.where(), row_factory=dict_row) as db:
    migrate(db)

with TestClient(create_app(database_url=url)) as alice, TestClient(create_app(database_url=url)) as bob:
    for client in (alice, bob):
        client.headers['Origin'] = 'http://localhost:5173'
        r = client.post('/api/auth/register', json={'name':'Card QA','email':f'card-{uuid4().hex}@example.com','password':'Password123456!'})
        assert r.status_code == 201, r.text
    payload = {'token':'demo_visa_4242','holder':'Card QA','month':12,'year':datetime.now(timezone.utc).year + 1}
    r = alice.post('/api/cards', json=payload)
    assert r.status_code == 201, r.text
    saved = r.json()['card']
    assert saved['last4'] == '4242' and 'token' not in saved and 'cvv' not in saved
    assert alice.get('/api/cards').json()['cards'][0]['id'] == saved['id']
    assert bob.get('/api/cards').json()['cards'] == []
    assert bob.delete('/api/cards/'+saved['id']).status_code == 404
    assert alice.post('/api/cards', json={**payload,'cvv':'123'}).status_code == 400
    purchase = {'items':[{'id':'top-luna','size':'S','color':'Blanco','quantity':1}], 'delivery':{'name':'Card QA','email':'qa@example.com','phone':'999999999','address':'Calle Prueba 123','city':'Lima','department':'Lima'}, 'idempotencyKey':str(uuid4()), 'paymentMethod':'tarjeta_prueba','savedCardId':saved['id']}
    assert bob.post('/api/orders',json=purchase).status_code == 404
    order = alice.post('/api/orders',json=purchase)
    assert order.status_code == 201, order.text
    order_id = order.json()['order']['id']
    assert order.json()['order']['estado'] == 'pendiente_pago'
    assert alice.post('/api/orders',json=purchase).json()['order']['id'] == order_id
    assert alice.post(f'/api/orders/{order_id}/cancel',json={}).status_code == 200
    assert alice.delete('/api/cards/'+saved['id']).status_code == 200
    assert alice.get('/api/cards').json()['cards'] == []
print('Demo cards: persistence, isolation, sensitive-input rejection, checkout, idempotency, deletion OK')
