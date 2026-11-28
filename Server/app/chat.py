"""Catalog-grounded conversation and outfit selection, without external calls.

Only context returned by this module should be persisted by the server. Client
messages never become system instructions, SQL, prices, or stock information.
"""
from __future__ import annotations

from copy import deepcopy
from decimal import Decimal
import re
import unicodedata


OCCASIONS = {
    "fiesta": "fiesta", "especial": "ocasión especial", "elegante": "elegante",
    "casual": "casual", "playa": "playa",
}
SLOT_LABELS = {
    "top": "parte superior", "bottom": "pantalón, falda o short",
    "dress": "vestido", "shoes": "calzado", "accessory": "accesorio",
    "outerwear": "saco o abrigo",
}
TONE_COLORS = {
    "Arena & lino": ["Arena", "Crema", "Blanco"], "Verde pino": ["Oliva"],
    "Negro noche": ["Negro"], "Mostaza ocre": ["Arena"],
    "Oliva suave": ["Oliva"], "Palo de rosa": ["Rosa", "Crema"],
}
NEUTRALS = {"blanco", "negro", "arena", "crema", "denim", "gris", "beige"}
SIZE_FIELDS = {"top": "size", "dress": "size", "outerwear": "size", "bottom": "bottomSize", "shoes": "shoeSize"}
SIZE_LABELS = {"size": "talla de prendas superiores", "bottomSize": "talla de pantalón o short", "shoeSize": "talla de calzado"}


def normalized(value):
    return "".join(c for c in unicodedata.normalize("NFD", str(value).lower()) if unicodedata.category(c) != "Mn")


def words(value):
    return set(re.findall(r"[a-z0-9]+", normalized(value)))


def detect_occasion(message):
    text = normalized(message)
    # Boundaries prevent "mar" matching "martes" or "maravilloso".
    patterns = [
        ("playa", r"\b(playa|mar|piscina|verano|balneario)\b"),
        ("especial", r"\b(boda|matrimonio|aniversario|graduacion|especial|promocion)\b"),
        ("fiesta", r"\b(fiesta|discoteca|cumpleanos|quinceanero|quinceanera)\b"),
        ("elegante", r"\b(elegante|formal|oficina|gala|ejecutivo|sastre|zastre|zaste)\b"),
        ("casual", r"\b(casual|causal|diario|diaria|paseo|cotidiano|cotidiana)\b"),
    ]
    for code, pattern in patterns:
        if re.search(pattern, text):
            return code
    return None


def slot_for(product):
    category = normalized(product.get("category", ""))
    groups = {
        "dress": ("vestido",),
        "shoes": ("zapato", "zapatilla", "taco", "sandalia", "bota", "calzado"),
        "bottom": ("pantalon", "jean", "short", "falda", "bermuda"),
        "outerwear": ("saco", "abrigo", "casaca", "blazer", "chaqueta"),
        "top": ("blusa", "camisa", "polo", "top", "camiseta", "chompa"),
        "accessory": ("accesorio", "collar", "gorra", "reloj", "bolso", "cartera", "sombrero", "arete", "cinturon"),
    }
    return next((slot for slot, terms in groups.items() if any(term in category for term in terms)), None)


def _has_stock(variant):
    try:
        return int(variant.get("stock", 0)) > 0
    except (TypeError, ValueError):
        return False


def _price(product):
    try:
        price = Decimal(str(product["price"]))
        return price if price.is_finite() and price > 0 else None
    except (KeyError, ValueError, ArithmeticError):
        return None


def _available(product, preferences, require_size=True):
    slot = slot_for(product)
    field = SIZE_FIELDS.get(slot)
    chosen = str(preferences.get(field, "") or "").strip() if field else ""
    variants = [v for v in product.get("variants", []) if _has_stock(v)]
    one_size = lambda v: normalized(v.get("size", "")) in {"unica", "unico", "one size"}
    if not require_size:
        return variants
    if field and not chosen:
        return [v for v in variants if one_size(v)]
    if field:
        return [v for v in variants if one_size(v) or normalized(v.get("size", "")) == normalized(chosen)]
    # Accessory sizes, when present, cannot be inferred from clothing size.
    return [v for v in variants if one_size(v)]


def _card(product, variants, *, slot=None, score=0, reason="", selected=None):
    result = deepcopy(product)
    result.update({"slot": slot or slot_for(product), "score": score, "reason": reason,
                   "variants": deepcopy(variants), "availableVariants": deepcopy(variants),
                   "selectedVariant": deepcopy(selected or (variants[0] if variants else None)),
                   "url": f"#/producto/{product['id']}"})
    result["sizes"] = sorted({str(v["size"]) for v in variants})
    result["colors"] = sorted({str(v["color"]) for v in variants})
    return result


def _answer(text, *, intent, products=None, context=None, occasion=None, **extra):
    return {"text": text, "products": products or [], "engine": "reglas", "intent": intent,
            "occasion": occasion, "context": context or {}, "missingSlots": [], "needsProfile": [], **extra}


def _faq(text):
    answers = []
    if re.search(r"horario|atiend|atencion|abren|abrir|cierran|cerrar|abiert|sabado|domingo|lunes|martes|miercoles|jueves|viernes", text):
        answers.append("Atendemos de lunes a sábado, de 9:00 a. m. a 9:00 p. m. (hora de Perú). Los domingos no atendemos.")
    if re.search(r"ubic|direccion|donde|local|tienda fisica|llegar", text):
        answers.append("Nuestra tienda física está en Jr. Amazonas 729, Chachapoyas, Perú.")
    if re.search(r"instagram|instagran|redes|red social|facebook|tiktok|whatsapp|telefono|contacto", text):
        answers.append("Nuestra única red social es Instagram: @vickychachapoyas. Puedes escribirnos en https://www.instagram.com/vickychachapoyas/. No tengo un teléfono o WhatsApp confirmado.")
    if re.search(r"envio|delivery|entrega", text):
        answers.append("El checkout calcula el envío: S/ 15, o gratis desde S/ 199. Para confirmar cobertura y fecha de entrega, escríbenos a Instagram @vickychachapoyas.")
    if re.search(r"devolucion|cambio|garantia", text):
        answers.append("Para cambios o devoluciones, confirma las condiciones de tu compra con la tienda por Instagram @vickychachapoyas; no tengo una política adicional confirmada.")
    if re.search(r"metodo.*pago|como.*pagar|tarjeta|yape|plin|transferencia", text):
        answers.append("El pedido se registra pendiente de pago por transferencia y la tienda confirma el abono. Coordina los datos de pago por Instagram @vickychachapoyas; no ingreses datos de tarjeta en el chat.")
    return answers


def _named_products(message, products):
    tokens = words(message)
    # Personal model names and full names are useful identifiers. Category-only
    # queries are handled separately, so "pantalón" cannot select a random model.
    generic = {"de", "del", "la", "el", "lino", "esencial", "sastre", "recto", "midi", "punto", "oxford", "azul", "hombro"}
    generic |= {word for p in products for word in words(p.get("category", ""))}
    generic |= {"camisa", "blusa", "polo", "top", "vestido", "pantalon", "short", "jean", "bolso", "reloj", "saco", "casaca", "blazer", "zapatillas", "zapatos"}
    matches = []
    for p in products:
        name = normalized(p.get("name", ""))
        distinct = words(name) - generic
        if (name and name in normalized(message)) or (distinct & tokens) or p["id"] in normalized(message):
            matches.append(p)
    return matches


def _product_answer(selected, preferences, context):
    cards, descriptions = [], []
    for product in selected[:4]:
        stock = _available(product, preferences, require_size=False)
        matched = _available(product, preferences)
        cards.append(_card(product, stock, reason="Información del catálogo; selecciona tu talla y color en la ficha."))
        price = _price(product)
        parts = [f"{product['name']}: S/ {price:.2f}." if price else product["name"] + "."]
        if product.get("material"):
            parts.append(f"Composición: {product['material']}.")
        if stock:
            parts.append("Variantes disponibles: " + "; ".join(f"{v['size']} / {v['color']} ({v['stock']} unidades)" for v in stock) + ".")
            field = SIZE_FIELDS.get(slot_for(product))
            if field and preferences.get(field):
                parts.append("Hay opciones en tu talla guardada." if matched else "No hay stock en tu talla guardada para esta prenda.")
        else:
            parts.append("Actualmente no tiene variantes con stock disponible.")
        descriptions.append(" ".join(parts))
    next_context = dict(context)
    if len(selected) == 1:
        next_context["productId"] = selected[0]["id"]
    return _answer("\n\n".join(descriptions), intent="product", products=cards, context=next_context, occasion=context.get("occasion"))


def _outfit(products, preferences, occasion, context, message):
    prefs = dict(preferences)
    text = normalized(message)
    if re.search(r"\b(hombre|masculino)\b", text):
        prefs["gender"] = "Hombre"
    elif re.search(r"\b(mujer|femenino)\b", text):
        prefs["gender"] = "Mujer"
    tones = {normalized(c) for t in prefs.get("tones", []) for c in TONE_COLORS.get(t, [t])}
    budget = prefs.get("budget")
    try:
        budget = Decimal(str(budget)) if budget else None
    except (ArithmeticError, ValueError):
        budget = None
    groups = {key: [] for key in SLOT_LABELS}
    needs = set()
    for p in products:
        slot = slot_for(p)
        affinity = p.get("occasions", {}).get(occasion)
        if not slot or not affinity or p.get("active") is False:
            continue
        if prefs.get("gender") and p.get("gender") not in {prefs["gender"], "Unisex"}:
            continue
        price = _price(p)
        if price is None or (budget and price > budget):
            continue
        available = _available(p, prefs)
        if not available:
            field = SIZE_FIELDS.get(slot)
            if field and not prefs.get(field) and _available(p, prefs, require_size=False):
                needs.add(field)
            continue
        colored = any(normalized(v.get("color")) in tones for v in available)
        fitted = bool(prefs.get("fit")) and prefs["fit"] == p.get("fit")
        score = int(affinity) + 15 * colored + 10 * fitted
        reason = f"Adecuada para {OCCASIONS[occasion]}"
        if colored:
            reason += ", con tonos de tus preferencias"
        if fitted:
            reason += ", con tu caída preferida"
        groups[slot].append(_card(p, available, slot=slot, score=score, reason=reason + "."))
    for group in groups.values():
        group.sort(key=lambda p: (-p["score"], p["id"]))

    # A complete outfit stays within a collection unless it is explicitly unisex.
    gender = prefs.get("gender")
    if not gender:
        base = groups["dress"][:1] if "vestido" in text else groups["top"][:1] or groups["dress"][:1] or groups["bottom"][:1]
        gender = base[0].get("gender") if base else None
        if gender and gender != "Unisex":
            groups = {slot: [p for p in group if p.get("gender") in {gender, "Unisex"}] for slot, group in groups.items()}
    dress_requested = "vestido" in text
    use_dress = bool(groups["dress"]) and (dress_requested or not (groups["top"] and groups["bottom"]))
    core = ["dress"] if use_dress else ["top", "bottom"]
    required = core + ["shoes", "accessory"]
    chosen = [groups[slot][0] for slot in required if groups[slot]]
    if occasion in {"elegante", "especial"} and groups["outerwear"] and not use_dress:
        chosen.append(groups["outerwear"][0])
    missing = [slot for slot in required if not groups[slot]]
    # Clothing preferences are exact size constraints; never silently substitute.
    relevant = {SIZE_FIELDS[s] for s in required if s in SIZE_FIELDS}
    needs &= relevant
    base_color = None
    for card in chosen:
        variants = card["variants"]
        variants.sort(key=lambda v: (-(3 * (normalized(v["color"]) in tones) + 2 * (normalized(v["color"]) == base_color) + (normalized(v["color"]) in NEUTRALS)), str(v["color"])))
        card["selectedVariant"] = deepcopy(variants[0])
        card["reason"] += f" Talla {variants[0]['size']}, color {variants[0]['color']}, con stock."
        if base_color is None:
            base_color = normalized(variants[0]["color"])
    total = sum((_price(p) for p in chosen), Decimal("0"))
    if chosen:
        introduction = "Te propongo este conjunto" if not missing else "Encontré estas piezas para empezar tu conjunto"
        text_result = f"{introduction} para {OCCASIONS[occasion]}, usando tus tallas y preferencias guardadas. Puedes abrir cada ficha para ver la prenda. Total de las piezas: S/ {total:.2f} (sin envío)."
    else:
        text_result = f"No encontré piezas disponibles para {OCCASIONS[occasion]} que cumplan tus tallas y preferencias."
    if missing:
        text_result += " Falta completar: " + ", ".join(SLOT_LABELS[s] for s in missing) + ". No sustituyo prendas por tallas sin confirmar o productos agotados."
    if needs:
        text_result += " Guarda en tu perfil: " + ", ".join(SIZE_LABELS[k] for k in sorted(needs)) + ", para poder completar la selección."
    if budget:
        text_result += f" Apliqué tu límite de S/ {budget:.2f} por prenda."
    next_context = {"occasion": occasion}
    return _answer(text_result, intent="outfit", products=chosen, context=next_context, occasion=occasion,
                   missingSlots=missing, needsProfile=sorted(needs), total=float(total), complete=not missing and bool(chosen))


def respond(message, products, preferences, context=None, occasion=None, product_id=None):
    """Return a grounded reply. ``context`` must come from server storage.

    Preferences: size, bottomSize, shoeSize, gender, fit, tones, budget (per
    product). Old preferences.occasions are deliberately not an implied request.
    """
    text = normalized(message).strip()
    context = {key: value for key, value in (context or {}).items() if key in {"occasion", "productId"}}
    if context.get("occasion") not in OCCASIONS:
        context.pop("occasion", None)
    prefs = preferences or {}
    faqs = _faq(text)
    if faqs:
        return _answer(" ".join(faqs), intent="faq", context=context, occasion=context.get("occasion"))
    if re.fullmatch(r"[¡!¿?.,\s]*(hola|holi|buenas|buenos dias|buenas tardes|buenas noches|hey)[!.,\s]*", text):
        return _answer("¡Hola! Soy tu asistente de estilo Vicky. Puedo ayudarte con productos, horarios y conjuntos. ¿Para qué ocasión quieres vestirte: fiesta, ocasión especial, elegante, casual o playa?", intent="greeting", context=context)
    if re.fullmatch(r"[¡!.,\s]*(gracias|muchas gracias|ok|listo)[!.,\s]*", text):
        return _answer("¡Con gusto! Si quieres otro conjunto, dime la ocasión; también puedes preguntarme por una prenda.", intent="acknowledgement", context=context)
    selected = [p for p in products if p["id"] == product_id] if product_id else _named_products(message, products)
    question = bool(re.search(r"precio|cuanto|cuesta|vale|talla|color|stock|material|tela|composicion|disponib|detalle|informacion", text))
    if not selected and question and context.get("productId"):
        selected = [p for p in products if p["id"] == context["productId"]]
    if selected:
        return _product_answer(selected, prefs, context)
    explicit_occasion = occasion if occasion in OCCASIONS else detect_occasion(message)
    outfit_request = bool(re.search(r"recom|look|conjunto|outfit|vestir|combina|ocasion|ropa|estilo", text))
    if question or (not explicit_occasion and not outfit_request):
        query_tokens = words(message)
        category_matches = []
        for p in products:
            category = normalized(p.get("category", ""))
            terms = words(category) | {t.rstrip("s") for t in words(category)}
            if query_tokens & terms:
                category_matches.append(p)
        if category_matches:
            return _product_answer(category_matches, prefs, context)
        if question:
            return _answer("Dime el nombre de la prenda o abre su ficha y pulsa «Consultar». Así puedo revisar su precio, material, colores y stock reales.", intent="clarify_product", context=context)
    code = explicit_occasion or (context.get("occasion") if outfit_request else None)
    if not code:
        return _answer("¿Para qué ocasión deseas el conjunto: fiesta, ocasión especial, elegante, casual o playa? Después combinaré prendas, calzado y accesorios según tus tallas y preferencias guardadas.", intent="ask_occasion", context=context)
    return _outfit(products, prefs, code, context, message)
