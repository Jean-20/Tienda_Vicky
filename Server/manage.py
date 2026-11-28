"""Non-destructive migration/seed commands for the Python Vicky API.

Run from Server: python manage.py migrate | seed | check
Functions also accept an existing psycopg connection for isolated integration tests.
"""
from __future__ import annotations

import certifi
import argparse
import json
import os
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

import psycopg
from dotenv import load_dotenv
from psycopg.rows import dict_row

ROOT = Path(__file__).resolve().parent

OCCASIONS = {
    "camisa-lino": {"casual": 90, "playa": 95, "elegante": 65},
    "pantalon-siena": {"elegante": 100, "especial": 90, "fiesta": 75},
    "vestido-olivia": {"especial": 100, "fiesta": 95, "elegante": 90},
    "blazer-emma": {"elegante": 100, "especial": 85, "casual": 60},
    "top-luna": {"casual": 95, "playa": 70},
    "jean-azul": {"casual": 100},
    "vestido-flora": {"especial": 85, "casual": 80, "playa": 75},
    "bolso-ines": {"casual": 85, "elegante": 80, "fiesta": 75, "especial": 80},
    "saco-vicente": {"elegante": 100, "especial": 95, "fiesta": 85},
    "casaca-norte": {"casual": 95},
    "camisa-bruno": {"elegante": 90, "especial": 85, "casual": 75},
    "polo-olmo": {"casual": 100, "playa": 80},
    "pantalon-diego": {"casual": 95, "elegante": 65},
    "short-rio": {"playa": 100, "casual": 85},
    "zapatillas-origen": {"casual": 100},
    "reloj-sierra": {"elegante": 90, "especial": 85, "casual": 80},
}


def database_url(*, direct: bool = False) -> str:
    load_dotenv(ROOT / ".env")
    url = os.getenv("DATABASE_URL_UNPOOLED") if direct else None
    url = url or os.getenv("DATABASE_URL")
    if not url:
        raise RuntimeError("Configura DATABASE_URL en Server/.env.")
    # A pooled Neon URL can derive its direct counterpart without exposing credentials.
    if direct:
        parts = urlsplit(url)
        hostname = parts.hostname or ""
        if hostname.endswith(".neon.tech") and "-pooler." in hostname:
            userinfo, separator, hostport = parts.netloc.rpartition("@")
            new_hostport = hostport.replace("-pooler.", ".", 1)
            netloc = (userinfo + separator if separator else "") + new_hostport
            url = urlunsplit(parts._replace(netloc=netloc))
    return url


def migrate(connection) -> list[str]:
    """Apply each version once in a transaction, preserving the existing 001 schema."""
    applied = []
    with connection.transaction():
        connection.execute(
            "CREATE TABLE IF NOT EXISTS schema_migration "
            "(version text PRIMARY KEY, aplicado_en timestamptz NOT NULL DEFAULT now())"
        )
        connection.execute("LOCK TABLE schema_migration IN EXCLUSIVE MODE")
        for path in sorted((ROOT / "db").glob("[0-9][0-9][0-9]_*.sql")):
            version = path.name.split("_", 1)[0]
            if connection.execute(
                "SELECT version FROM schema_migration WHERE version=%s", (version,)
            ).fetchone():
                continue
            connection.execute(path.read_text(encoding="utf-8"), prepare=False)
            connection.execute("INSERT INTO schema_migration(version) VALUES (%s)", (version,))
            applied.append(version)
    return applied


def seed(connection) -> int:
    """Insert only missing sample rows; never overwrite merchandise or replenish stock."""
    document = json.loads((ROOT / "data" / "catalog.json").read_text(encoding="utf-8"))
    created = 0
    with connection.transaction():
        for product in document["products"]:
            connection.execute(
                "INSERT INTO categoria(nombre) VALUES (%s) ON CONFLICT DO NOTHING",
                (product["category"],),
            )
            connection.execute(
                """INSERT INTO producto
                (id,id_categoria,nombre,descripcion,precio,precio_anterior,imagen_url,material,genero,etiqueta)
                SELECT %s,id,%s,%s,%s,%s,%s,%s,%s,%s FROM categoria WHERE nombre=%s
                ON CONFLICT DO NOTHING""",
                (product["id"], product["name"], product["description"], product["price"],
                 product.get("oldPrice"), product["image"], product["material"],
                 product["gender"], product.get("tag"), product["category"]),
            )
            for occasion, affinity in OCCASIONS[product["id"]].items():
                connection.execute(
                    "INSERT INTO producto_ocasion SELECT %s,id,%s FROM ocasion WHERE codigo=%s "
                    "ON CONFLICT DO NOTHING", (product["id"], affinity, occasion),
                )
            for size in product["sizes"]:
                connection.execute("INSERT INTO talla(nombre) VALUES (%s) ON CONFLICT DO NOTHING", (size,))
                for color in product["colors"]:
                    connection.execute(
                        "INSERT INTO color(nombre,codigo_hex) VALUES (%s,%s) ON CONFLICT DO NOTHING",
                        (color, document["colors"].get(color)),
                    )
                    variant = connection.execute(
                        """INSERT INTO variante_producto(id_producto,id_talla,id_color,sku,stock)
                        SELECT %s,t.id,c.id,%s,10 FROM talla t CROSS JOIN color c
                        WHERE t.nombre=%s AND c.nombre=%s ON CONFLICT DO NOTHING RETURNING id""",
                        (product["id"], f"{product['id']}-{size}-{color}", size, color),
                    ).fetchone()
                    if variant:
                        variant_id = variant["id"] if isinstance(variant, dict) else variant[0]
                        connection.execute(
                            "INSERT INTO movimiento_inventario(id_variante,cantidad,motivo) "
                            "VALUES (%s,10,'Stock inicial de ejemplo')", (variant_id,),
                        )
                        created += 1
    return created


def check(connection) -> dict:
    """Return aggregate schema counts only, without printing accounts or credentials."""
    with connection.transaction():
        connection.execute("SET TRANSACTION READ ONLY")
        row = connection.execute(
            """SELECT
            (SELECT count(*) FROM schema_migration) migraciones,
            (SELECT count(*) FROM producto) productos,
            (SELECT count(*) FROM variante_producto) variantes,
            (SELECT count(*) FROM ocasion) ocasiones,
            (SELECT count(*) FROM conversacion_chat) conversaciones"""
        ).fetchone()
    return row


def main():
    parser = argparse.ArgumentParser(description="Administración de la base de datos Vicky")
    parser.add_argument("command", choices=("migrate", "seed", "check"))
    args = parser.parse_args()
    try:
        with psycopg.connect(database_url(direct=args.command == "migrate"), row_factory=dict_row, sslrootcert=certifi.where()) as connection:
            if args.command == "migrate":
                versions = migrate(connection)
                print("Migraciones aplicadas: " + (", ".join(versions) or "ninguna; base actualizada"))
            elif args.command == "seed":
                count = seed(connection)
                print(f"Catálogo preparado. Variantes de ejemplo nuevas: {count}. Stock existente conservado.")
            else:
                print(json.dumps(check(connection), ensure_ascii=False))
    except (RuntimeError, psycopg.Error) as error:
        # Connection exceptions can include database URLs; output safe identifiers only.
        parser.exit(1, f"No se pudo completar {args.command}: {type(error).__name__}. Revisa la conexión y migraciones.\n")


if __name__ == "__main__":
    main()
