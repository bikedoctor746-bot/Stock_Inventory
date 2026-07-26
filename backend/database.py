import os
from datetime import datetime
from bson import ObjectId
from dotenv import load_dotenv

load_dotenv()

MONGO_URI = os.getenv("MONGO_URI") or os.getenv("MONGODB_URI")
DB_NAME = os.getenv("DB_NAME", "inventory_db")

from werkzeug.security import generate_password_hash, check_password_hash

db = None
use_fallback = False
mock_items = []
mock_transactions = []
mock_id_counter = 1

mock_users = {
    "admin": generate_password_hash("admin123")
}

def authenticate_user(username, password):
    username = (username or "").strip().lower()
    if not username or not password:
        return False, "Username and password are required"
    
    if not use_fallback and db is not None:
        user = db.users.find_one({"username": username})
        if user and check_password_hash(user["password_hash"], password):
            return True, {"username": username, "role": user.get("role", "admin")}
        return False, "Invalid username or password"
    else:
        if username in mock_users and check_password_hash(mock_users[username], password):
            return True, {"username": username, "role": "admin"}
        return False, "Invalid username or password"

def register_user(username, password):
    username = (username or "").strip().lower()
    if not username or len(username) < 3:
        return False, "Username must be at least 3 characters long"
    if not password or len(password) < 4:
        return False, "Password must be at least 4 characters long"

    pass_hash = generate_password_hash(password)
    
    if not use_fallback and db is not None:
        if db.users.find_one({"username": username}):
            return False, "Username already exists"
        db.users.insert_one({
            "username": username,
            "password_hash": pass_hash,
            "role": "admin",
            "created_at": datetime.utcnow().isoformat()
        })
        return True, "User registered successfully"
    else:
        if username in mock_users:
            return False, "Username already exists"
        mock_users[username] = pass_hash
        return True, "User registered successfully"


def serialize_doc(doc):
    """Convert MongoDB BSON types to JSON serializable Python types."""
    if doc is None:
        return None
    if isinstance(doc, list):
        return [serialize_doc(item) for item in doc]
    
    res = {}
    for key, value in doc.items():
        if key == "_id":
            res["id"] = str(value)
        elif isinstance(value, ObjectId):
            res[key] = str(value)
        elif isinstance(value, datetime):
            res[key] = value.isoformat()
        else:
            res[key] = value
    return res

def init_db():
    global db, use_fallback
    if MONGO_URI:
        try:
            import pymongo
            client = pymongo.MongoClient(MONGO_URI, serverSelectionTimeoutMS=5000)
            # Verify connection
            client.admin.command('ping')
            db = client[DB_NAME]
            # Ensure indexes
            db.items.create_index("sku", unique=True, sparse=True)
            db.items.create_index("name")
            db.transactions.create_index("created_at")
            print("Successfully connected to MongoDB Atlas!")
            use_fallback = False
            return True
        except Exception as e:
            print(f"MongoDB Atlas connection failed: {e}. Switching to memory storage mode.")
            use_fallback = True
    else:
        print("MONGO_URI not set. Running in local memory mode for demonstration.")
        use_fallback = True
    
    # Initialize seed data if fallback is active and empty
    if use_fallback and not mock_items:
        _seed_mock_data()
    return False

def _seed_mock_data():
    global mock_id_counter, mock_items, mock_transactions
    initial_items = [
        {
            "_id": "item_1",
            "name": "Wireless Ergonomic Mouse",
            "sku": "TECH-001",
            "category": "Electronics",
            "quantity": 45,
            "cost_price": 500.00,
            "selling_price": 999.00,
            "min_stock": 10,
            "description": "2.4G Wireless mouse with rechargeable battery",
            "created_at": datetime.utcnow().isoformat(),
            "updated_at": datetime.utcnow().isoformat()
        },
        {
            "_id": "item_2",
            "name": "Mechanical Keyboard RGB",
            "sku": "TECH-002",
            "category": "Electronics",
            "quantity": 18,
            "cost_price": 1800.00,
            "selling_price": 3499.00,
            "min_stock": 5,
            "description": "Hot-swappable mechanical keyboard with blue switches",
            "created_at": datetime.utcnow().isoformat(),
            "updated_at": datetime.utcnow().isoformat()
        },
        {
            "_id": "item_3",
            "name": "USB-C Fast Charger 65W",
            "sku": "TECH-003",
            "category": "Accessories",
            "quantity": 4,
            "cost_price": 450.00,
            "selling_price": 899.00,
            "min_stock": 10,  # Low stock alert!
            "description": "Dual port GaN fast wall charger",
            "created_at": datetime.utcnow().isoformat(),
            "updated_at": datetime.utcnow().isoformat()
        },
        {
            "_id": "item_4",
            "name": "Noise Cancelling Headphones",
            "sku": "AUDIO-101",
            "category": "Audio",
            "quantity": 12,
            "cost_price": 2500.00,
            "selling_price": 4999.00,
            "min_stock": 8,
            "description": "Over-ear bluetooth headphones with active noise cancellation",
            "created_at": datetime.utcnow().isoformat(),
            "updated_at": datetime.utcnow().isoformat()
        }
    ]
    mock_items.extend(initial_items)
    mock_id_counter = 5

    # Seed initial transaction history
    mock_transactions.extend([
        {
            "_id": "tx_1",
            "type": "STOCK_IN",
            "item_id": "item_1",
            "item_name": "Wireless Ergonomic Mouse",
            "sku": "TECH-001",
            "quantity": 50,
            "unit_price": 500.00,
            "total_amount": 25000.00,
            "notes": "Initial purchase order",
            "created_at": datetime.utcnow().isoformat()
        },
        {
            "_id": "tx_2",
            "type": "STOCK_OUT",
            "item_id": "item_1",
            "item_name": "Wireless Ergonomic Mouse",
            "sku": "TECH-001",
            "quantity": 5,
            "unit_price": 999.00,
            "cost_price": 500.00,
            "total_amount": 4995.00,
            "profit": 2495.00,
            "notes": "Customer order #1001",
            "created_at": datetime.utcnow().isoformat()
        }
    ])

def get_items(search=None, category=None, low_stock=False):
    if not use_fallback and db is not None:
        query = {}
        if search:
            query["$or"] = [
                {"name": {"$regex": search, "$options": "i"}},
                {"sku": {"$regex": search, "$options": "i"}},
                {"category": {"$regex": search, "$options": "i"}}
            ]
        if category and category != "All":
            query["category"] = category
        
        items = list(db.items.find(query))
        serialized = serialize_doc(items)
        if low_stock:
            serialized = [item for item in serialized if item.get("quantity", 0) <= item.get("min_stock", 5)]
        return serialized
    else:
        results = list(mock_items)
        if search:
            s = search.lower()
            results = [
                i for i in results 
                if s in i.get("name", "").lower() or s in i.get("sku", "").lower() or s in i.get("category", "").lower()
            ]
        if category and category != "All":
            results = [i for i in results if i.get("category") == category]
        if low_stock:
            results = [i for i in results if i.get("quantity", 0) <= i.get("min_stock", 5)]
        return serialize_doc(results)

def get_item_by_id(item_id):
    if not use_fallback and db is not None:
        try:
            doc = db.items.find_one({"_id": ObjectId(item_id)})
            return serialize_doc(doc)
        except Exception:
            return None
    else:
        for item in mock_items:
            if str(item["_id"]) == str(item_id):
                return serialize_doc(item)
        return None

def add_item(data):
    global mock_id_counter
    now = datetime.utcnow().isoformat()
    doc = {
        "name": data.get("name", "").strip(),
        "sku": data.get("sku", "").strip().upper(),
        "category": data.get("category", "General").strip(),
        "quantity": int(data.get("quantity", 0)),
        "cost_price": float(data.get("cost_price", 0.0)),
        "selling_price": float(data.get("selling_price", 0.0)),
        "min_stock": int(data.get("min_stock", 5)),
        "description": data.get("description", "").strip(),
        "created_at": now,
        "updated_at": now
    }
    
    if not use_fallback and db is not None:
        res = db.items.insert_one(doc)
        doc["_id"] = res.inserted_id
        return serialize_doc(doc)
    else:
        doc["_id"] = f"item_{mock_id_counter}"
        mock_id_counter += 1
        mock_items.append(doc)
        return serialize_doc(doc)

def update_item(item_id, data):
    now = datetime.utcnow().isoformat()
    updates = {
        "updated_at": now
    }
    if "name" in data: updates["name"] = data["name"].strip()
    if "sku" in data: updates["sku"] = data["sku"].strip().upper()
    if "category" in data: updates["category"] = data["category"].strip()
    if "quantity" in data: updates["quantity"] = int(data["quantity"])
    if "cost_price" in data: updates["cost_price"] = float(data["cost_price"])
    if "selling_price" in data: updates["selling_price"] = float(data["selling_price"])
    if "min_stock" in data: updates["min_stock"] = int(data["min_stock"])
    if "description" in data: updates["description"] = data["description"].strip()

    if not use_fallback and db is not None:
        try:
            res = db.items.find_one_and_update(
                {"_id": ObjectId(item_id)},
                {"$set": updates},
                return_document=pymongo.ReturnDocument.AFTER
            )
            return serialize_doc(res)
        except Exception:
            return None
    else:
        for item in mock_items:
            if str(item["_id"]) == str(item_id):
                item.update(updates)
                return serialize_doc(item)
        return None

def delete_item(item_id):
    if not use_fallback and db is not None:
        try:
            res = db.items.delete_one({"_id": ObjectId(item_id)})
            return res.deleted_count > 0
        except Exception:
            return False
    else:
        global mock_items
        initial_len = len(mock_items)
        mock_items = [i for i in mock_items if str(i["_id"]) != str(item_id)]
        return len(mock_items) < initial_len

def record_transaction(tx_type, item_id, qty, unit_price=None, notes=""):
    """
    tx_type: 'STOCK_IN' (Purchase) or 'STOCK_OUT' (Sale)
    """
    global mock_id_counter
    item = get_item_by_id(item_id)
    if not item:
        raise ValueError("Item not found")

    qty = int(qty)
    if qty <= 0:
        raise ValueError("Quantity must be greater than 0")

    current_qty = item.get("quantity", 0)
    cost_price = item.get("cost_price", 0.0)
    selling_price = item.get("selling_price", 0.0)

    if tx_type == "STOCK_OUT":
        if current_qty < qty:
            raise ValueError(f"Insufficient stock! Available: {current_qty}, Requested: {qty}")
        new_qty = current_qty - qty
        price = unit_price if unit_price is not None else selling_price
        total_amount = qty * price
        profit = qty * (price - cost_price)
    elif tx_type == "STOCK_IN":
        new_qty = current_qty + qty
        price = unit_price if unit_price is not None else cost_price
        total_amount = qty * price
        profit = 0.0
    else:
        raise ValueError("Invalid transaction type")

    # Update item quantity
    update_item(item_id, {"quantity": new_qty})

    now = datetime.utcnow().isoformat()
    tx_doc = {
        "type": tx_type,
        "item_id": item_id,
        "item_name": item.get("name"),
        "sku": item.get("sku"),
        "quantity": qty,
        "unit_price": price,
        "cost_price": cost_price,
        "total_amount": total_amount,
        "profit": profit if tx_type == "STOCK_OUT" else 0.0,
        "notes": notes,
        "created_at": now
    }

    if not use_fallback and db is not None:
        res = db.transactions.insert_one(tx_doc)
        tx_doc["_id"] = res.inserted_id
        return serialize_doc(tx_doc)
    else:
        tx_doc["_id"] = f"tx_{mock_id_counter}"
        mock_id_counter += 1
        mock_transactions.insert(0, tx_doc)
        return serialize_doc(tx_doc)

def get_transactions():
    if not use_fallback and db is not None:
        txs = list(db.transactions.find().sort("created_at", -1))
        return serialize_doc(txs)
    else:
        return serialize_doc(mock_transactions)

def get_financial_summary():
    items = get_items()
    transactions = get_transactions()

    total_stock_items = sum(i.get("quantity", 0) for i in items)
    inventory_val_cost = sum(i.get("quantity", 0) * i.get("cost_price", 0.0) for i in items)
    inventory_val_sell = sum(i.get("quantity", 0) * i.get("selling_price", 0.0) for i in items)
    potential_profit = inventory_val_sell - inventory_val_cost

    total_revenue = 0.0
    total_cogs = 0.0
    total_purchases_expense = 0.0
    net_profit = 0.0

    for tx in transactions:
        tx_type = tx.get("type")
        amt = float(tx.get("total_amount", 0.0))
        qty = int(tx.get("quantity", 0))
        cost = float(tx.get("cost_price", 0.0))

        if tx_type == "STOCK_OUT":
            total_revenue += amt
            cogs_item = qty * cost
            total_cogs += cogs_item
            net_profit += (amt - cogs_item)
        elif tx_type == "STOCK_IN":
            total_purchases_expense += amt

    total_expenses = total_cogs + total_purchases_expense
    profit_margin = ((net_profit / total_revenue) * 100) if total_revenue > 0 else 0.0

    low_stock_count = sum(1 for i in items if i.get("quantity", 0) <= i.get("min_stock", 5))
    out_of_stock_count = sum(1 for i in items if i.get("quantity", 0) == 0)

    # Categories breakdown
    categories = {}
    for i in items:
        cat = i.get("category", "General")
        if cat not in categories:
            categories[cat] = {"count": 0, "value": 0.0}
        categories[cat]["count"] += i.get("quantity", 0)
        categories[cat]["value"] += (i.get("quantity", 0) * i.get("cost_price", 0.0))

    return {
        "inventory_summary": {
            "total_skus": len(items),
            "total_items_count": total_stock_items,
            "valuation_at_cost": round(inventory_val_cost, 2),
            "valuation_at_selling": round(inventory_val_sell, 2),
            "potential_profit": round(potential_profit, 2),
            "low_stock_alerts": low_stock_count,
            "out_of_stock": out_of_stock_count
        },
        "financial_summary": {
            "total_revenue": round(total_revenue, 2),
            "cost_of_goods_sold": round(total_cogs, 2),
            "stock_purchases_expense": round(total_purchases_expense, 2),
            "total_expenses": round(total_expenses, 2),
            "net_profit": round(net_profit, 2),
            "profit_margin_percent": round(profit_margin, 2)
        },
        "categories_breakdown": categories,
        "is_mongodb": not use_fallback
    }