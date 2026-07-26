import os
from flask import Flask, request, jsonify
from flask_cors import CORS
from database import (
    init_db, get_items, get_item_by_id, add_item, 
    update_item, delete_item, record_transaction, 
    get_transactions, get_financial_summary,
    authenticate_user, register_user
)

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})

# Initialize Database connection
with app.app_context():
    init_db()

@app.route("/", methods=["GET"])
def home():
    return jsonify({
        "status": "online",
        "service": "Stock Inventory Management API",
        "version": "1.0.0",
        "docs": {
            "health": "/api/health",
            "auth": "/api/auth/login",
            "items": "/api/items",
            "transactions": "/api/transactions",
            "analytics": "/api/analytics/summary"
        }
    })

@app.route("/api/health", methods=["GET"])
def health_check():
    db_status = init_db()
    return jsonify({
        "status": "healthy",
        "mongodb_connected": db_status
    })

# --- AUTH ENDPOINTS ---

@app.route("/api/auth/login", methods=["POST"])
def login():
    data = request.get_json() or {}
    username = data.get("username")
    password = data.get("password")

    success, user_or_err = authenticate_user(username, password)
    if not success:
        return jsonify({"success": False, "error": user_or_err}), 401
    
    return jsonify({
        "success": True,
        "message": "Login successful",
        "user": user_or_err,
        "token": f"session_token_{user_or_err['username']}_active"
    })

@app.route("/api/auth/register", methods=["POST"])
def register():
    data = request.get_json() or {}
    username = data.get("username")
    password = data.get("password")

    success, msg = register_user(username, password)
    if not success:
        return jsonify({"success": False, "error": msg}), 400

    return jsonify({"success": True, "message": msg})


# --- ITEM ENDPOINTS ---

@app.route("/api/items", methods=["GET"])
def list_items():
    search = request.args.get("search")
    category = request.args.get("category")
    low_stock = request.args.get("low_stock") == "true"
    items = get_items(search=search, category=category, low_stock=low_stock)
    return jsonify({"success": True, "count": len(items), "data": items})

@app.route("/api/items/<item_id>", methods=["GET"])
def get_item(item_id):
    item = get_item_by_id(item_id)
    if not item:
        return jsonify({"success": False, "error": "Item not found"}), 404
    return jsonify({"success": True, "data": item})

@app.route("/api/items", methods=["POST"])
def create_item():
    data = request.get_json()
    if not data or not data.get("name") or not data.get("sku"):
        return jsonify({"success": False, "error": "Item name and SKU are required"}), 400

    try:
        new_item = add_item(data)
        return jsonify({"success": True, "message": "Item added successfully", "data": new_item}), 210
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 400

@app.route("/api/items/<item_id>", methods=["PUT"])
def edit_item(item_id):
    data = request.get_json()
    if not data:
        return jsonify({"success": False, "error": "No update payload provided"}), 400

    updated = update_item(item_id, data)
    if not updated:
        return jsonify({"success": False, "error": "Item not found or failed to update"}), 404
    return jsonify({"success": True, "message": "Item updated successfully", "data": updated})

@app.route("/api/items/<item_id>", methods=["DELETE"])
def remove_item(item_id):
    success = delete_item(item_id)
    if not success:
        return jsonify({"success": False, "error": "Item not found"}), 404
    return jsonify({"success": True, "message": "Item deleted successfully"})

# --- TRANSACTION ENDPOINTS ---

@app.route("/api/transactions/stock-in", methods=["POST"])
def stock_in():
    data = request.get_json()
    if not data or not data.get("item_id") or not data.get("quantity"):
        return jsonify({"success": False, "error": "item_id and quantity are required"}), 400

    try:
        tx = record_transaction(
            tx_type="STOCK_IN",
            item_id=data["item_id"],
            qty=data["quantity"],
            unit_price=data.get("unit_price"),
            notes=data.get("notes", "")
        )
        return jsonify({"success": True, "message": "Stock added successfully", "data": tx})
    except ValueError as ve:
        return jsonify({"success": False, "error": str(ve)}), 400
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@app.route("/api/transactions/stock-out", methods=["POST"])
def stock_out():
    data = request.get_json()
    if not data or not data.get("item_id") or not data.get("quantity"):
        return jsonify({"success": False, "error": "item_id and quantity are required"}), 400

    try:
        tx = record_transaction(
            tx_type="STOCK_OUT",
            item_id=data["item_id"],
            qty=data["quantity"],
            unit_price=data.get("unit_price"),
            notes=data.get("notes", "")
        )
        return jsonify({"success": True, "message": "Stock removed / Sale recorded successfully", "data": tx})
    except ValueError as ve:
        return jsonify({"success": False, "error": str(ve)}), 400
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@app.route("/api/transactions", methods=["GET"])
def list_transactions():
    txs = get_transactions()
    return jsonify({"success": True, "count": len(txs), "data": txs})

# --- FINANCIAL ANALYTICS ENDPOINTS ---

@app.route("/api/analytics/summary", methods=["GET"])
def analytics_summary():
    summary = get_financial_summary()
    return jsonify({"success": True, "data": summary})

if __name__ == "__main__":
    port = int(os.getenv("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=True)
