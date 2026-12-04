from flask import Flask, request, jsonify, session, send_from_directory
from werkzeug.security import check_password_hash, generate_password_hash
from functools import wraps
from db import get_db_connection
from datetime import datetime, date
from decimal import Decimal, InvalidOperation
import os
import math

app = Flask(__name__)

# ------------------------------------------------------------
# CONFIGURATION
# ------------------------------------------------------------

app.secret_key = os.environ.get("FRESHFIRST_SECRET_KEY")
if not app.secret_key:
    raise RuntimeError("FRESHFIRST_SECRET_KEY environment variable is not set.")

app.config.update(
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax"
)

FRONTEND_FOLDER = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "frontend")
)

PRIORITY_ORDER = {
    "CRITICAL": 1,
    "HIGH": 2,
    "MEDIUM": 3,
    "INSPECTION": 4,
    "LOW": 5
}

ALLOWED_ACTION_STATUSES = ("PENDING", "IN_PROGRESS", "DONE")
ALLOWED_PRIORITIES = ("CRITICAL", "HIGH", "MEDIUM", "LOW", "INSPECTION")

DEFAULT_SETTINGS = {
    "expiryThreshold": "3",
    "criticalThreshold": "0",
    "defaultTemperature": "4"
}


# ------------------------------------------------------------
# COMMON HELPERS
# ------------------------------------------------------------

def api_error(message, status_code=400):
    return jsonify({"status": "error", "message": str(message)}), status_code


def db_connection():
    connection = get_db_connection()
    if connection is None:
        raise RuntimeError("Database connection failed.")
    return connection


def login_required(function):
    @wraps(function)
    def wrapper(*args, **kwargs):
        if "user_id" not in session:
            return api_error("Please login first.", 401)
        return function(*args, **kwargs)
    return wrapper


def admin_required(function):
    @wraps(function)
    @login_required
    def wrapper(*args, **kwargs):
        if session.get("role") != "ADMIN":
            return api_error("Administrator permission required.", 403)
        return function(*args, **kwargs)
    return wrapper


def json_value(value):
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, Decimal):
        return float(value)
    return value


def serialize_rows(rows):
    for row in rows:
        for key, value in list(row.items()):
            row[key] = json_value(value)
    return rows


def parse_date(value, field_name):
    if value in (None, ""):
        return None
    try:
        return datetime.strptime(str(value), "%Y-%m-%d").date()
    except (TypeError, ValueError):
        raise ValueError(f"Enter a valid {field_name} (YYYY-MM-DD).")


def parse_money(value, field_name="Price", allow_blank=True):
    if value in (None, ""):
        if allow_blank:
            return Decimal("0.00")
        raise ValueError(f"{field_name} is required.")

    if isinstance(value, bool):
        raise ValueError(f"Enter a valid {field_name.lower()}.")

    try:
        amount = Decimal(str(value).strip())
        if not amount.is_finite() or amount < 0:
            raise ValueError
        if amount > Decimal("99999999.99"):
            raise ValueError
        if amount != amount.quantize(Decimal("0.01")):
            raise ValueError
        return amount.quantize(Decimal("0.01"))
    except (InvalidOperation, ValueError, TypeError):
        raise ValueError(
            f"{field_name} must be a valid non-negative amount with up to 2 decimal places."
        )


def get_priority(product):
    today = date.today()
    expiry = product.get("expiry_date")

    if isinstance(expiry, str):
        expiry = date.fromisoformat(expiry[:10])

    if expiry and expiry < today:
        return "CRITICAL"

    if product.get("storage_temperature") is None:
        return "INSPECTION"

    minimum = product.get("min_storage_temp")
    maximum = product.get("max_storage_temp")

    if minimum is None or maximum is None:
        return "INSPECTION"

    temperature = float(product["storage_temperature"])
    minimum = float(minimum)
    maximum = float(maximum)

    if temperature < minimum or temperature > maximum:
        return "HIGH"

    days_left = (expiry - today).days if expiry else 999999
    near_days = int(product.get("near_expiry_days") or 3)

    if days_left <= near_days:
        return "MEDIUM"

    return "LOW"


def prepare_product(product):
    if not product:
        return product

    for field in ("purchase_date", "expiry_date", "created_at"):
        if product.get(field) is not None:
            product[field] = json_value(product[field])

    for field in ("storage_temperature", "min_storage_temp", "max_storage_temp"):
        if product.get(field) is not None:
            product[field] = float(product[field])

    price = product.get("unit_price")
    product["unit_price"] = float(price) if price is not None else 0.0
    product["unitPrice"] = product["unit_price"]

    product["imagePath"] = product.get("image_path")
    product["image_path"] = product.get("image_path")

    product["is_active"] = bool(product.get("is_active", 1))

    try:
        product["stock_value"] = round(
            float(product.get("quantity") or 0) * product["unit_price"], 2
        )
    except (ValueError, TypeError):
        product["stock_value"] = 0.0

    expiry = product.get("expiry_date")
    if expiry:
        expiry_date = (
            date.fromisoformat(expiry[:10])
            if isinstance(expiry, str)
            else expiry
        )
        product["daysLeft"] = (expiry_date - date.today()).days
    else:
        product["daysLeft"] = None

    product["priority"] = get_priority(product)
    return product


def get_product_details(cursor, product_id=None):
    sql = """
        SELECT
            p.product_id,
            p.product_name,
            p.category_id,
            c.category_name,
            p.quantity,
            p.unit,
            p.unit_price,
            p.image_path,
            p.purchase_date,
            p.expiry_date,
            p.storage_temperature,
            c.min_storage_temp,
            c.max_storage_temp,
            c.near_expiry_days,
            p.created_by,
            p.created_at,
            p.is_active
        FROM products p
        JOIN categories c ON c.category_id = p.category_id
        WHERE p.is_active = 1
    """

    if product_id is not None:
        cursor.execute(sql + " AND p.product_id = %s", (product_id,))
        return cursor.fetchone()

    cursor.execute(sql + " ORDER BY p.product_id DESC")
    return cursor.fetchall()


def add_history(cursor, product_id, activity, details=""):
    cursor.execute(
        """
        INSERT INTO history (product_id, user_id, activity, details)
        VALUES (%s, %s, %s, %s)
        """,
        (product_id, session.get("user_id"), activity, details)
    )


def parse_product_data(data):
    product_name = str(
        data.get("productName", data.get("product_name", ""))
    ).strip()

    category_name = str(
        data.get("category", data.get("category_name", ""))
    ).strip()

    quantity_value = data.get("quantity")
    unit = str(data.get("unit", "kg")).strip() or "kg"

    purchase_date = data.get(
        "purchaseDate", data.get("purchase_date")
    )

    expiry_date = data.get(
        "expiryDate", data.get("expiry_date")
    )

    temperature = data.get(
        "storageTemperature",
        data.get("storage_temperature", data.get("temperature"))
    )

    unit_price = data.get(
        "unitPrice", data.get("unit_price", data.get("price"))
    )

    image_path = data.get(
        "imagePath", data.get("image_path")
    )

    if not product_name or not category_name:
        raise ValueError("Product name and category are required.")

    if len(product_name) > 120 or len(unit) > 20:
        raise ValueError("Product name or unit is too long.")

    if isinstance(quantity_value, bool):
        raise ValueError("Quantity must be a positive whole number.")

    try:
        quantity_text = str(quantity_value).strip()
        if not quantity_text.isdigit() or int(quantity_text) <= 0:
            raise ValueError
        quantity = int(quantity_text)
    except (ValueError, TypeError):
        raise ValueError("Quantity must be a positive whole number.")

    purchase_object = parse_date(purchase_date, "purchase date")
    expiry_object = parse_date(expiry_date, "expiry date")

    if expiry_object is None:
        raise ValueError("Expiry date is required.")

    if purchase_object and purchase_object > expiry_object:
        raise ValueError("Purchase date cannot be after expiry date.")

    if temperature in (None, ""):
        temperature = None
    else:
        try:
            if isinstance(temperature, bool):
                raise ValueError
            temperature = float(temperature)
            if not math.isfinite(temperature) or not -50 <= temperature <= 100:
                raise ValueError
        except (ValueError, TypeError):
            raise ValueError(
                "Enter a valid storage temperature between -50 and 100."
            )

    price = parse_money(unit_price, "Unit price")

    image_path = str(image_path).strip() if image_path is not None else None

    if image_path and len(image_path) > 255:
        raise ValueError("Image path must not exceed 255 characters.")

    return {
        "product_name": product_name,
        "category_name": category_name,
        "quantity": quantity,
        "unit": unit,
        "purchase_date": purchase_object,
        "expiry_date": expiry_object,
        "temperature": temperature,
        "unit_price": price,
        "image_path": image_path or None
    }


def parse_category_data(data, existing=None):
    existing = existing or {}

    name = str(data.get(
        "category_name",
        data.get("categoryName", existing.get("category_name", ""))
    )).strip()

    minimum = data.get(
        "min_storage_temp",
        data.get("minStorageTemp", existing.get("min_storage_temp"))
    )

    maximum = data.get(
        "max_storage_temp",
        data.get("maxStorageTemp", existing.get("max_storage_temp"))
    )

    near_days = data.get(
        "near_expiry_days",
        data.get("nearExpiryDays", existing.get("near_expiry_days", 3))
    )

    image_path = data.get(
        "image_path",
        data.get("imagePath", existing.get("image_path"))
    )

    if not name or len(name) > 60:
        raise ValueError("Enter a valid category name.")

    try:
        minimum = float(minimum)
        maximum = float(maximum)

        if not math.isfinite(minimum) or not math.isfinite(maximum):
            raise ValueError

        if minimum < -50 or maximum > 100 or minimum > maximum:
            raise ValueError

    except (ValueError, TypeError):
        raise ValueError("Enter valid minimum and maximum temperatures.")

    try:
        if isinstance(near_days, bool):
            raise ValueError
        days = int(near_days)
        if str(near_days).strip() != str(days) or days < 0:
            raise ValueError
    except (ValueError, TypeError):
        raise ValueError("Near-expiry days must be a non-negative whole number.")

    image_path = str(image_path).strip() if image_path is not None else None

    if image_path and len(image_path) > 255:
        raise ValueError("Category image path must not exceed 255 characters.")

    return {
        "category_name": name,
        "min_storage_temp": minimum,
        "max_storage_temp": maximum,
        "near_expiry_days": days,
        "image_path": image_path or None
    }


# ------------------------------------------------------------
# FRONTEND
# ------------------------------------------------------------

@app.route("/")
def home():
    return send_from_directory(FRONTEND_FOLDER, "index.html")


@app.route("/<page>.html")
def frontend_pages(page):
    return send_from_directory(FRONTEND_FOLDER, page + ".html")


@app.route("/<path:filename>")
def frontend_static(filename):
    return send_from_directory(FRONTEND_FOLDER, filename)


# ------------------------------------------------------------
# HEALTH, LOGIN, CURRENT USER, LOGOUT
# ------------------------------------------------------------

@app.route("/api/health", methods=["GET"])
def health():
    connection = None
    try:
        connection = db_connection()
        return jsonify({
            "status": "success",
            "message": "Fresh First backend and database are running."
        })
    except Exception as error:
        return api_error(error, 500)
    finally:
        if connection:
            connection.close()


@app.route("/api/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    username = str(data.get("username", "")).strip()
    password = data.get("password", "")

    if not username or not isinstance(password, str) or not password:
        return api_error("Username and password are required.", 400)

    connection = None
    cursor = None

    try:
        connection = db_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute(
            """
            SELECT user_id, full_name, username, password_hash, role
            FROM users
            WHERE username = %s
            """,
            (username,)
        )

        user = cursor.fetchone()

        if not user or not check_password_hash(user["password_hash"], password):
            return api_error("Invalid username or password.", 401)

        session.clear()
        session["user_id"] = user["user_id"]
        session["username"] = user["username"]
        session["full_name"] = user["full_name"]
        session["role"] = user["role"]

        return jsonify({
            "status": "success",
            "message": "Login successful!",
            "user": {
                "user_id": user["user_id"],
                "full_name": user["full_name"],
                "username": user["username"],
                "role": user["role"]
            }
        })

    except Exception as error:
        print("Login Error:", error)
        return api_error("An error occurred during login.", 500)

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


@app.route("/api/me", methods=["GET"])
@login_required
def current_user():
    return jsonify({
        "status": "success",
        "user": {
            "user_id": session["user_id"],
            "username": session["username"],
            "full_name": session["full_name"],
            "role": session["role"]
        }
    })


@app.route("/api/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({
        "status": "success",
        "message": "Logged out successfully."
    })


# ------------------------------------------------------------
# PRODUCTS / STOCK
# ------------------------------------------------------------

@app.route("/api/products", methods=["GET"])
@login_required
def get_products():
    connection = None
    cursor = None

    try:
        connection = db_connection()
        cursor = connection.cursor(dictionary=True)

        products = get_product_details(cursor)

        for product in products:
            prepare_product(product)

        return jsonify({
            "status": "success",
            "products": products
        })

    except Exception as error:
        print("Get Products Error:", error)
        return api_error("Unable to retrieve products.", 500)

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


@app.route("/api/products", methods=["POST"])
@login_required
def add_product():
    data = request.get_json(silent=True) or {}

    try:
        product = parse_product_data(data)
    except ValueError as error:
        return api_error(error, 400)

    connection = None
    cursor = None

    try:
        connection = db_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute(
            "SELECT category_id FROM categories WHERE category_name = %s",
            (product["category_name"],)
        )

        category = cursor.fetchone()

        if not category:
            return api_error("Selected category does not exist.", 400)

        cursor.execute(
            """
            INSERT INTO products
                (product_name, category_id, quantity, unit,
                 purchase_date, expiry_date, storage_temperature,
                 unit_price, image_path, created_by)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (
                product["product_name"],
                category["category_id"],
                product["quantity"],
                product["unit"],
                product["purchase_date"],
                product["expiry_date"],
                product["temperature"],
                product["unit_price"],
                product["image_path"],
                session["user_id"]
            )
        )

        product_id = cursor.lastrowid

        add_history(
            cursor,
            product_id,
            "PRODUCT ADDED",
            "Product added to stock."
        )

        connection.commit()

        return jsonify({
            "status": "success",
            "message": "Product added successfully!",
            "product_id": product_id
        }), 201

    except Exception as error:
        if connection:
            connection.rollback()

        print("Add Product Error:", error)
        return api_error("Unable to add product.", 500)

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


@app.route("/api/products/<int:product_id>", methods=["PUT"])
@login_required
def update_product(product_id):
    data = request.get_json(silent=True) or {}

    connection = None
    cursor = None

    try:
        connection = db_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute(
            """
            SELECT p.*, c.category_name
            FROM products p
            JOIN categories c ON c.category_id = p.category_id
            WHERE p.product_id = %s AND p.is_active = 1
            """,
            (product_id,)
        )

        old = cursor.fetchone()

        if not old:
            return api_error("Active product not found.", 404)

        merged = {
            "productName": data.get(
                "productName",
                data.get("product_name", old["product_name"])
            ),
            "category": data.get(
                "category",
                data.get("category_name", old["category_name"])
            ),
            "quantity": data.get("quantity", old["quantity"]),
            "unit": data.get("unit", old["unit"]),
            "purchaseDate": data.get(
                "purchaseDate",
                data.get("purchase_date", json_value(old["purchase_date"]))
            ),
            "expiryDate": data.get(
                "expiryDate",
                data.get("expiry_date", json_value(old["expiry_date"]))
            ),
            "storageTemperature": data.get(
                "storageTemperature",
                data.get(
                    "storage_temperature",
                    data.get("temperature", old["storage_temperature"])
                )
            ),
            "unitPrice": data.get(
                "unitPrice",
                data.get("unit_price", old.get("unit_price"))
            ),
            "imagePath": data.get(
                "imagePath",
                data.get("image_path", old.get("image_path"))
            )
        }

        product = parse_product_data(merged)

        cursor.execute(
            "SELECT category_id FROM categories WHERE category_name = %s",
            (product["category_name"],)
        )

        category = cursor.fetchone()

        if not category:
            return api_error("Selected category does not exist.", 400)

        cursor.execute(
            """
            UPDATE products
            SET product_name = %s,
                category_id = %s,
                quantity = %s,
                unit = %s,
                purchase_date = %s,
                expiry_date = %s,
                storage_temperature = %s,
                unit_price = %s,
                image_path = %s
            WHERE product_id = %s AND is_active = 1
            """,
            (
                product["product_name"],
                category["category_id"],
                product["quantity"],
                product["unit"],
                product["purchase_date"],
                product["expiry_date"],
                product["temperature"],
                product["unit_price"],
                product["image_path"],
                product_id
            )
        )

        add_history(
            cursor,
            product_id,
            "PRODUCT UPDATED",
            "Product details updated."
        )

        connection.commit()

        return jsonify({
            "status": "success",
            "message": "Product updated successfully!",
            "product_id": product_id
        })

    except ValueError as error:
        return api_error(error, 400)

    except Exception as error:
        if connection:
            connection.rollback()

        print("Update Product Error:", error)
        return api_error("Unable to update product.", 500)

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


@app.route("/api/products/<int:product_id>", methods=["DELETE"])
@login_required
def archive_product(product_id):
    connection = None
    cursor = None

    try:
        connection = db_connection()
        cursor = connection.cursor()

        cursor.execute(
            """
            UPDATE products
            SET is_active = 0
            WHERE product_id = %s AND is_active = 1
            """,
            (product_id,)
        )

        if cursor.rowcount == 0:
            connection.rollback()
            return api_error("Active product not found.", 404)

        add_history(
            cursor,
            product_id,
            "PRODUCT ARCHIVED",
            "Product removed from active stock."
        )

        connection.commit()

        return jsonify({
            "status": "success",
            "message": "Product archived successfully.",
            "product_id": product_id
        })

    except Exception as error:
        if connection:
            connection.rollback()

        print("Archive Product Error:", error)
        return api_error("Unable to archive product.", 500)

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


# ------------------------------------------------------------
# CATEGORIES
# ------------------------------------------------------------

@app.route("/api/categories", methods=["GET"])
@login_required
def get_categories():
    connection = None
    cursor = None

    try:
        connection = db_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute(
            """
            SELECT category_id, category_name, image_path,
                   min_storage_temp, max_storage_temp, near_expiry_days
            FROM categories
            ORDER BY category_name
            """
        )

        categories = cursor.fetchall()
        serialize_rows(categories)

        for item in categories:
            for field in ("min_storage_temp", "max_storage_temp"):
                if item[field] is not None:
                    item[field] = float(item[field])

        return jsonify({
            "status": "success",
            "categories": categories
        })

    except Exception as error:
        print("Get Categories Error:", error)
        return api_error("Unable to retrieve categories.", 500)

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


@app.route("/api/categories", methods=["POST"])
@admin_required
def add_category():
    data = request.get_json(silent=True) or {}

    try:
        category = parse_category_data(data)
    except ValueError as error:
        return api_error(error, 400)

    connection = None
    cursor = None

    try:
        connection = db_connection()
        cursor = connection.cursor()

        cursor.execute(
            """
            INSERT INTO categories
                (category_name, min_storage_temp, max_storage_temp,
                 near_expiry_days, image_path)
            VALUES (%s, %s, %s, %s, %s)
            """,
            (
                category["category_name"],
                category["min_storage_temp"],
                category["max_storage_temp"],
                category["near_expiry_days"],
                category["image_path"]
            )
        )

        category_id = cursor.lastrowid
        connection.commit()

        return jsonify({
            "status": "success",
            "message": "Category added successfully!",
            "category_id": category_id
        }), 201

    except Exception as error:
        if connection:
            connection.rollback()

        print("Add Category Error:", error)
        return api_error(
            "Unable to add category. Check whether the name already exists.",
            400
        )

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


@app.route("/api/categories/<int:category_id>", methods=["PUT"])
@admin_required
def update_category(category_id):
    data = request.get_json(silent=True) or {}

    connection = None
    cursor = None

    try:
        connection = db_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute(
            """
            SELECT category_id, category_name, min_storage_temp,
                   max_storage_temp, near_expiry_days, image_path
            FROM categories
            WHERE category_id = %s
            """,
            (category_id,)
        )

        existing = cursor.fetchone()

        if not existing:
            return api_error("Category not found.", 404)

        category = parse_category_data(data, existing)

        cursor.execute(
            """
            UPDATE categories
            SET category_name = %s,
                min_storage_temp = %s,
                max_storage_temp = %s,
                near_expiry_days = %s,
                image_path = %s
            WHERE category_id = %s
            """,
            (
                category["category_name"],
                category["min_storage_temp"],
                category["max_storage_temp"],
                category["near_expiry_days"],
                category["image_path"],
                category_id
            )
        )

        connection.commit()

        return jsonify({
            "status": "success",
            "message": "Category updated successfully!",
            "category_id": category_id
        })

    except ValueError as error:
        return api_error(error, 400)

    except Exception as error:
        if connection:
            connection.rollback()

        print("Update Category Error:", error)
        return api_error("Unable to update category.", 500)

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


# ------------------------------------------------------------
# DASHBOARD
# ------------------------------------------------------------

@app.route("/api/dashboard", methods=["GET"])
@login_required
def dashboard():
    connection = None
    cursor = None

    try:
        connection = db_connection()
        cursor = connection.cursor(dictionary=True)

        products = get_product_details(cursor)

        totals = {
            "totalProducts": len(products),
            "criticalProducts": 0,
            "highProducts": 0,
            "expiredProducts": 0,
            "warningProducts": 0
        }

        for product in products:
            priority = get_priority(product)

            if priority == "CRITICAL":
                totals["criticalProducts"] += 1

            if priority == "HIGH":
                totals["highProducts"] += 1

            expiry = product["expiry_date"]

            if isinstance(expiry, str):
                expiry = date.fromisoformat(expiry[:10])

            if expiry and expiry < date.today():
                totals["expiredProducts"] += 1

            if priority in ("CRITICAL", "HIGH", "MEDIUM", "INSPECTION"):
                totals["warningProducts"] += 1

        return jsonify({"status": "success", **totals})

    except Exception as error:
        print("Dashboard Error:", error)
        return api_error("Unable to load dashboard.", 500)

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


# ------------------------------------------------------------
# VERIFICATIONS
# ------------------------------------------------------------

@app.route("/api/verifications", methods=["GET", "POST"])
@login_required
def manage_verifications():
    connection = None
    cursor = None

    if request.method == "GET":
        try:
            connection = db_connection()
            cursor = connection.cursor(dictionary=True)

            cursor.execute(
                """
                SELECT v.verification_id, v.product_id,
                       p.product_name, v.actual_temperature,
                       v.verification_status AS status, v.remarks,
                       v.verified_at, u.full_name AS verified_by
                FROM verifications v
                LEFT JOIN products p ON p.product_id = v.product_id
                LEFT JOIN users u ON u.user_id = v.verified_by
                ORDER BY v.verified_at DESC
                """
            )

            records = cursor.fetchall()
            serialize_rows(records)

            return jsonify({
                "status": "success",
                "verifications": records
            })

        except Exception as error:
            print("Get Verifications Error:", error)
            return api_error("Unable to retrieve verification records.", 500)

        finally:
            if cursor:
                cursor.close()
            if connection:
                connection.close()

    data = request.get_json(silent=True) or {}

    product_id = data.get("product_id", data.get("productId"))
    product_name = data.get("product_name", data.get("productName"))

    temperature = data.get(
        "actualTemperature",
        data.get("actual_temperature", data.get("temperature"))
    )

    remarks = str(data.get("remarks", "")).strip()[:255]

    try:
        if isinstance(temperature, bool):
            raise ValueError

        temperature = float(temperature)

        if not math.isfinite(temperature) or not -50 <= temperature <= 100:
            raise ValueError

    except (ValueError, TypeError):
        return api_error(
            "Enter a valid actual temperature between -50 and 100.",
            400
        )

    if not product_id and not product_name:
        return api_error("Select a product to verify.", 400)

    try:
        connection = db_connection()
        cursor = connection.cursor(dictionary=True)

        if product_id:
            cursor.execute(
                """
                SELECT p.product_id, p.product_name,
                       c.min_storage_temp, c.max_storage_temp
                FROM products p
                JOIN categories c ON c.category_id = p.category_id
                WHERE p.product_id = %s AND p.is_active = 1
                """,
                (product_id,)
            )
        else:
            cursor.execute(
                """
                SELECT p.product_id, p.product_name,
                       c.min_storage_temp, c.max_storage_temp
                FROM products p
                JOIN categories c ON c.category_id = p.category_id
                WHERE p.product_name = %s AND p.is_active = 1
                ORDER BY p.product_id DESC
                LIMIT 1
                """,
                (str(product_name).strip(),)
            )

        product = cursor.fetchone()

        if not product:
            return api_error("Active product not found.", 404)

        minimum = product["min_storage_temp"]
        maximum = product["max_storage_temp"]

        if minimum is None or maximum is None:
            verification_status = "WARNING"
        elif temperature < float(minimum) or temperature > float(maximum):
            verification_status = "UNSAFE"
        else:
            verification_status = "SAFE"

        cursor.execute(
            """
            INSERT INTO verifications
                (product_id, verified_by, actual_temperature,
                 verification_status, remarks)
            VALUES (%s, %s, %s, %s, %s)
            """,
            (
                product["product_id"],
                session["user_id"],
                temperature,
                verification_status,
                remarks or None
            )
        )

        verification_id = cursor.lastrowid

        add_history(
            cursor,
            product["product_id"],
            "PRODUCT VERIFIED",
            "Verification result: " + verification_status
        )

        connection.commit()

        return jsonify({
            "status": "success",
            "message": "Product verification completed.",
            "verification_id": verification_id,
            "verificationStatus": verification_status
        }), 201

    except Exception as error:
        if connection:
            connection.rollback()

        print("Product Verification Error:", error)
        return api_error("Unable to save product verification.", 500)

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


# ------------------------------------------------------------
# PRIORITY
# ------------------------------------------------------------

@app.route("/api/priority", methods=["GET"])
@login_required
def get_priority_products():
    connection = None
    cursor = None

    try:
        connection = db_connection()
        cursor = connection.cursor(dictionary=True)

        products = get_product_details(cursor)

        for product in products:
            prepare_product(product)

        products.sort(
            key=lambda item: (
                PRIORITY_ORDER.get(item.get("priority"), 5),
                item.get("daysLeft")
                if item.get("daysLeft") is not None
                else 999999
            )
        )

        selected = request.args.get("priority", "").strip().upper()

        if selected == "INSPECTION NEEDED":
            selected = "INSPECTION"

        if selected:
            products = [
                product for product in products
                if product.get("priority") == selected
            ]

        return jsonify({
            "status": "success",
            "count": len(products),
            "products": products
        })

    except Exception as error:
        print("Priority Error:", error)
        return api_error("Unable to load priority products.", 500)

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


# ------------------------------------------------------------
# ACTIONS
# ------------------------------------------------------------

@app.route("/api/actions", methods=["GET"])
@login_required
def get_actions():
    connection = None
    cursor = None

    try:
        connection = db_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute(
            """
            SELECT a.action_id, a.product_id, p.product_name,
                   a.assigned_to, u.full_name AS assigned_name,
                   a.action_type, a.priority,
                   a.action_status AS status, a.action_status,
                   a.description, a.created_at, a.completed_at
            FROM actions a
            LEFT JOIN products p ON p.product_id = a.product_id
            LEFT JOIN users u ON u.user_id = a.assigned_to
            ORDER BY a.created_at DESC
            """
        )

        actions = cursor.fetchall()
        serialize_rows(actions)

        return jsonify({
            "status": "success",
            "actions": actions
        })

    except Exception as error:
        print("Get Actions Error:", error)
        return api_error("Unable to retrieve actions.", 500)

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


@app.route("/api/actions", methods=["POST"])
@login_required
def add_action():
    data = request.get_json(silent=True) or {}

    product_id = data.get("productId", data.get("product_id"))
    product_name = data.get("productName", data.get("product_name"))

    action_type = (
        data.get("actionType")
        or data.get("action_type")
        or data.get("suggested_action")
        or data.get("suggestedAction")
    )

    description = str(
        data.get("description", data.get("remarks", ""))
    ).strip()

    priority = str(data.get("priority", "MEDIUM")).upper()
    assigned_to = data.get("assignedTo", data.get("assigned_to"))

    if (not product_id and not product_name) or not action_type:
        return api_error("Product and action type are required.", 400)

    if priority not in ALLOWED_PRIORITIES:
        return api_error("Invalid priority.", 400)

    if len(str(action_type).strip()) > 80:
        return api_error("Action type must not exceed 80 characters.", 400)

    try:
        product_id = int(product_id) if product_id not in (None, "") else None
        assigned_to = int(assigned_to) if assigned_to not in (None, "") else None
    except (TypeError, ValueError):
        return api_error("Invalid product ID or assigned user ID.", 400)

    connection = None
    cursor = None

    try:
        connection = db_connection()
        cursor = connection.cursor(dictionary=True)

        if product_id is not None:
            cursor.execute(
                """
                SELECT product_id FROM products
                WHERE product_id = %s AND is_active = 1
                """,
                (product_id,)
            )
        else:
            cursor.execute(
                """
                SELECT product_id FROM products
                WHERE product_name = %s AND is_active = 1
                ORDER BY product_id DESC LIMIT 1
                """,
                (str(product_name).strip(),)
            )

        product = cursor.fetchone()

        if not product:
            return api_error("Active product not found.", 404)

        product_id = product["product_id"]

        if assigned_to is not None:
            cursor.execute(
                "SELECT user_id FROM users WHERE user_id = %s",
                (assigned_to,)
            )

            if not cursor.fetchone():
                return api_error("Assigned user not found.", 404)

        cursor.execute(
            "SET @freshfirst_actor_user_id = %s",
            (session["user_id"],)
        )

        cursor.execute(
            """
            INSERT INTO actions
                (product_id, assigned_to, action_type, priority,
                 action_status, description)
            VALUES (%s, %s, %s, %s, 'PENDING', %s)
            """,
            (
                product_id,
                assigned_to,
                str(action_type).strip(),
                priority,
                description or None
            )
        )

        action_id = cursor.lastrowid
        connection.commit()

        return jsonify({
            "status": "success",
            "message": "Action created successfully.",
            "action_id": action_id
        }), 201

    except Exception as error:
        if connection:
            connection.rollback()

        print("Add Action Error:", error)
        return api_error("Unable to create action.", 500)

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


@app.route("/api/actions/<int:action_id>", methods=["PUT"])
@login_required
def update_action(action_id):
    data = request.get_json(silent=True) or {}

    new_status = str(
        data.get("status", data.get("action_status", ""))
    ).upper()

    if new_status not in ALLOWED_ACTION_STATUSES:
        return api_error("Choose PENDING, IN_PROGRESS or DONE.", 400)

    connection = None
    cursor = None

    try:
        connection = db_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute(
            "SELECT action_id FROM actions WHERE action_id = %s",
            (action_id,)
        )

        if not cursor.fetchone():
            return api_error("Action not found.", 404)

        cursor.execute(
            "SET @freshfirst_actor_user_id = %s",
            (session["user_id"],)
        )

        cursor.execute(
            """
            UPDATE actions
            SET action_status = %s,
                completed_at = CASE
                    WHEN %s = 'DONE' THEN CURRENT_TIMESTAMP
                    ELSE NULL
                END
            WHERE action_id = %s
            """,
            (new_status, new_status, action_id)
        )

        connection.commit()

        return jsonify({
            "status": "success",
            "message": "Action updated successfully."
        })

    except Exception as error:
        if connection:
            connection.rollback()

        print("Update Action Error:", error)
        return api_error("Unable to update action.", 500)

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


# ------------------------------------------------------------
# HISTORY
# ------------------------------------------------------------

@app.route("/api/history", methods=["GET"])
@login_required
def get_history():
    connection = None
    cursor = None

    try:
        connection = db_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute(
            """
            SELECT h.history_id, h.product_id, p.product_name,
                   h.user_id, u.full_name AS user_name,
                   h.activity, h.details, h.activity_time
            FROM history h
            LEFT JOIN products p ON p.product_id = h.product_id
            LEFT JOIN users u ON u.user_id = h.user_id
            ORDER BY h.activity_time DESC
            """
        )

        records = cursor.fetchall()
        serialize_rows(records)

        return jsonify({
            "status": "success",
            "history": records
        })

    except Exception as error:
        print("History Error:", error)
        return api_error("Unable to retrieve history.", 500)

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


# ------------------------------------------------------------
# USERS
# ------------------------------------------------------------

@app.route("/api/users", methods=["GET"])
@admin_required
def get_users():
    connection = None
    cursor = None

    try:
        connection = db_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute(
            """
            SELECT user_id, full_name, username, role
            FROM users
            ORDER BY user_id DESC
            """
        )

        return jsonify({
            "status": "success",
            "users": cursor.fetchall()
        })

    except Exception as error:
        print("Users Error:", error)
        return api_error("Unable to retrieve users.", 500)

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


@app.route("/api/users", methods=["POST"])
@admin_required
def add_user():
    data = request.get_json(silent=True) or {}

    full_name = str(
        data.get("fullName", data.get("full_name", ""))
    ).strip()

    username = str(data.get("username", "")).strip()
    password = data.get("password", "")
    role = str(data.get("role", "STAFF")).upper()

    if not full_name or not username or not isinstance(password, str) or not password:
        return api_error("Full name, username and password are required.", 400)

    if len(username) > 50:
        return api_error("Username must not exceed 50 characters.", 400)

    if role not in ("ADMIN", "MANAGER", "STAFF"):
        return api_error("Invalid user role.", 400)

    if len(password) < 6:
        return api_error("Password must contain at least 6 characters.", 400)

    connection = None
    cursor = None

    try:
        connection = db_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute(
            "SELECT user_id FROM users WHERE username = %s",
            (username,)
        )

        if cursor.fetchone():
            return api_error("Username already exists.", 409)

        cursor.execute(
            """
            INSERT INTO users (full_name, username, password_hash, role)
            VALUES (%s, %s, %s, %s)
            """,
            (
                full_name,
                username,
                generate_password_hash(password),
                role
            )
        )

        user_id = cursor.lastrowid
        connection.commit()

        return jsonify({
            "status": "success",
            "message": "User created successfully.",
            "user_id": user_id
        }), 201

    except Exception as error:
        if connection:
            connection.rollback()

        print("Add User Error:", error)
        return api_error("Unable to create user.", 500)

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


# ------------------------------------------------------------
# REPORTS
# ------------------------------------------------------------

@app.route("/api/reports", methods=["GET", "POST"])
@login_required
def manage_reports():
    report_type = request.args.get("type", "stock").strip().lower()

    if request.method == "POST":
        data = request.get_json(silent=True) or {}
        report_type = str(data.get("type", "stock")).strip().lower()

    if report_type not in ("stock", "verification", "actions", "sales"):
        return api_error("Invalid report type.", 400)

    connection = None
    cursor = None

    try:
        connection = db_connection()
        cursor = connection.cursor(dictionary=True)

        if report_type == "stock":
            cursor.execute(
                """
                SELECT p.product_id, p.product_name, c.category_name,
                       p.quantity, p.unit, p.unit_price, p.image_path,
                       (p.quantity * p.unit_price) AS stock_value,
                       p.purchase_date, p.expiry_date,
                       p.storage_temperature, p.created_at
                FROM products p
                JOIN categories c ON c.category_id = p.category_id
                WHERE p.is_active = 1
                ORDER BY p.expiry_date ASC
                """
            )

        elif report_type == "verification":
            cursor.execute(
                """
                SELECT v.verification_id, v.product_id, p.product_name,
                       v.actual_temperature,
                       v.verification_status AS status,
                       v.remarks, v.verified_at,
                       u.full_name AS verified_by
                FROM verifications v
                LEFT JOIN products p ON p.product_id = v.product_id
                LEFT JOIN users u ON u.user_id = v.verified_by
                ORDER BY v.verified_at DESC
                """
            )

        elif report_type == "actions":
            cursor.execute(
                """
                SELECT a.action_id, a.product_id, p.product_name,
                       a.assigned_to, u.full_name AS assigned_name,
                       a.action_type, a.priority, a.description,
                       a.action_status AS status,
                       a.created_at, a.completed_at
                FROM actions a
                LEFT JOIN products p ON p.product_id = a.product_id
                LEFT JOIN users u ON u.user_id = a.assigned_to
                ORDER BY a.created_at DESC
                """
            )

        else:
            cursor.execute(
                """
                SELECT s.sale_id, s.customer_id,
                       COALESCE(c.customer_name, 'Walk-in Customer') AS customer_name,
                       s.sale_date, s.sale_status,
                       COUNT(si.sale_item_id) AS total_items,
                       s.total_amount
                FROM sales s
                LEFT JOIN customers c ON c.customer_id = s.customer_id
                LEFT JOIN sale_items si ON si.sale_id = s.sale_id
                GROUP BY s.sale_id, s.customer_id, c.customer_name,
                         s.sale_date, s.sale_status, s.total_amount
                ORDER BY s.sale_date DESC, s.sale_id DESC
                """
            )

        records = cursor.fetchall()
        serialize_rows(records)

        return jsonify({
            "status": "success",
            "reportType": report_type,
            "count": len(records),
            "records": records,
            "message": "Report data retrieved successfully."
        })

    except Exception as error:
        print("Reports Error:", error)
        return api_error("Unable to load report data.", 500)

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


# ------------------------------------------------------------
# SETTINGS
# ------------------------------------------------------------

@app.route("/api/settings", methods=["GET", "PUT"])
@login_required
def manage_settings():
    if request.method == "GET":
        return jsonify({
            "status": "success",
            "settings": DEFAULT_SETTINGS,
            "message": "These are default settings. This database has no settings table."
        })

    if session.get("role") != "ADMIN":
        return api_error("Administrator access required.", 403)

    return api_error(
        "Settings cannot be saved because the current database has no app_settings table. No database changes were made.",
        501
    )


# ------------------------------------------------------------
# CUSTOMERS
# ------------------------------------------------------------

@app.route("/api/customers", methods=["GET"])
@login_required
def get_customers():
    connection = None
    cursor = None

    try:
        connection = db_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute(
            """
            SELECT customer_id, customer_name, phone, created_at
            FROM customers
            ORDER BY customer_name
            """
        )

        customers = cursor.fetchall()
        serialize_rows(customers)

        return jsonify({
            "status": "success",
            "customers": customers
        })

    except Exception as error:
        print("Get Customers Error:", error)
        return api_error("Unable to retrieve customers.", 500)

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


@app.route("/api/customers", methods=["POST"])
@login_required
def add_customer():
    data = request.get_json(silent=True) or {}

    customer_name = str(
        data.get("customer_name", data.get("customerName", ""))
    ).strip()

    phone = str(data.get("phone", "")).strip()

    if not customer_name:
        return api_error("Customer name is required.", 400)

    if len(customer_name) > 100:
        return api_error("Customer name is too long.", 400)

    if phone and len(phone) > 20:
        return api_error("Phone number is too long.", 400)

    connection = None
    cursor = None

    try:
        connection = db_connection()
        cursor = connection.cursor()

        cursor.execute(
            """
            INSERT INTO customers (customer_name, phone)
            VALUES (%s, %s)
            """,
            (customer_name, phone or None)
        )

        customer_id = cursor.lastrowid
        connection.commit()

        return jsonify({
            "status": "success",
            "message": "Customer added successfully.",
            "customer_id": customer_id
        }), 201

    except Exception as error:
        if connection:
            connection.rollback()

        print("Add Customer Error:", error)
        return api_error("Unable to add customer.", 500)

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


# ------------------------------------------------------------
# CUSTOMER SALES
# ------------------------------------------------------------

@app.route("/api/customers/<int:customer_id>/sales", methods=["GET"])
@login_required
def customer_sales(customer_id):
    connection = None
    cursor = None

    try:
        connection = db_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute(
            """
            SELECT customer_id, customer_name
            FROM customers
            WHERE customer_id = %s
            """,
            (customer_id,)
        )

        customer = cursor.fetchone()

        if not customer:
            return api_error("Customer not found.", 404)

        cursor.execute(
            """
            SELECT s.sale_id, s.customer_id, c.customer_name,
                   s.sale_date, s.sale_status, s.total_amount,
                   COUNT(si.sale_item_id) AS total_items
            FROM sales s
            LEFT JOIN customers c ON c.customer_id = s.customer_id
            LEFT JOIN sale_items si ON si.sale_id = s.sale_id
            WHERE s.customer_id = %s
            GROUP BY s.sale_id, s.customer_id, c.customer_name,
                     s.sale_date, s.sale_status, s.total_amount
            ORDER BY s.sale_date DESC, s.sale_id DESC
            """,
            (customer_id,)
        )

        records = cursor.fetchall()
        serialize_rows(records)

        return jsonify({
            "status": "success",
            "customer": customer,
            "sales": records
        })

    except Exception as error:
        print("Customer Sales Error:", error)
        return api_error("Unable to retrieve customer sales.", 500)

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


# ------------------------------------------------------------
# SALES
# ------------------------------------------------------------

@app.route("/api/sales", methods=["GET", "POST"])
@login_required
def manage_sales():

    # ---------------- GET SALES ----------------

    if request.method == "GET":
        connection = None
        cursor = None

        try:
            connection = db_connection()
            cursor = connection.cursor(dictionary=True)

            cursor.execute(
                """
                SELECT s.sale_id, s.customer_id,
                       COALESCE(c.customer_name, 'Walk-in Customer') AS customer_name,
                       s.sale_date, s.sale_status,
                       COUNT(si.sale_item_id) AS total_items,
                       s.total_amount
                FROM sales s
                LEFT JOIN customers c ON c.customer_id = s.customer_id
                LEFT JOIN sale_items si ON si.sale_id = s.sale_id
                GROUP BY s.sale_id, s.customer_id, c.customer_name,
                         s.sale_date, s.sale_status, s.total_amount
                ORDER BY s.sale_date DESC, s.sale_id DESC
                """
            )

            sales = cursor.fetchall()
            serialize_rows(sales)

            return jsonify({
                "status": "success",
                "sales": sales
            })

        except Exception as error:
            print("Get Sales Error:", error)
            return api_error("Unable to retrieve sales.", 500)

        finally:
            if cursor:
                cursor.close()
            if connection:
                connection.close()

    # ---------------- CREATE SALE ----------------

    data = request.get_json(silent=True) or {}

    customer_type = str(
        data.get("customer_type", data.get("customerType", "walkin"))
    ).strip().lower()

    customer_id = data.get("customer_id", data.get("customerId"))
    items = data.get("items", [])

    if customer_type not in ("registered", "walkin", "walk-in"):
        return api_error("Invalid customer type.", 400)

    if not isinstance(items, list) or not items:
        return api_error("Add at least one product to the sale.", 400)

    if customer_type == "registered":
        try:
            customer_id = int(customer_id)
            if customer_id <= 0:
                raise ValueError
        except (ValueError, TypeError):
            return api_error("Select a registered customer.", 400)
    else:
        customer_id = None

    # Validate and combine duplicate product lines.
    combined_items = {}

    try:
        for item in items:
            if not isinstance(item, dict):
                raise ValueError("Invalid sale item.")

            product_id = int(item.get("product_id", item.get("productId")))
            quantity = int(item.get("quantity"))

            if product_id <= 0 or quantity <= 0:
                raise ValueError("Product and quantity must be positive.")

            # The sale price is taken from the submitted sale item.
            # The database price is used if the frontend does not send one.
            supplied_price = item.get("unit_price", item.get("unitPrice"))

            if supplied_price not in (None, ""):
                unit_price = parse_money(supplied_price, "Sale price", False)
            else:
                unit_price = None

            if product_id not in combined_items:
                combined_items[product_id] = {
                    "quantity": 0,
                    "unit_price": unit_price
                }

            combined_items[product_id]["quantity"] += quantity

            if unit_price is not None:
                combined_items[product_id]["unit_price"] = unit_price

    except (ValueError, TypeError) as error:
        return api_error(error, 400)

    connection = None
    cursor = None

    try:
        connection = db_connection()
        cursor = connection.cursor(dictionary=True)

        # Check registered customer.
        if customer_id is not None:
            cursor.execute(
                """
                SELECT customer_id
                FROM customers
                WHERE customer_id = %s
                """,
                (customer_id,)
            )

            if not cursor.fetchone():
                return api_error("Selected customer does not exist.", 404)

        # Lock products while checking stock.
        sale_lines = []
        calculated_total = Decimal("0.00")

        for product_id, item in combined_items.items():

            cursor.execute(
                """
                SELECT product_id, product_name, quantity,
                       unit_price, is_active
                FROM products
                WHERE product_id = %s
                FOR UPDATE
                """,
                (product_id,)
            )

            product = cursor.fetchone()

            if not product or not product["is_active"]:
                raise ValueError(
                    f"Product ID {product_id} is not available."
                )

            if int(product["quantity"]) < item["quantity"]:
                raise ValueError(
                    f"Not enough stock for {product['product_name']}. "
                    f"Available: {product['quantity']}."
                )

            if item["unit_price"] is None:
                unit_price = parse_money(
                    product["unit_price"],
                    "Product price",
                    False
                )
            else:
                unit_price = item["unit_price"]

            line_total = (
                unit_price * Decimal(item["quantity"])
            ).quantize(Decimal("0.01"))

            calculated_total += line_total

            sale_lines.append({
                "product_id": product_id,
                "product_name": product["product_name"],
                "quantity": item["quantity"],
                "unit_price": unit_price,
                "line_total": line_total
            })

        calculated_total = calculated_total.quantize(Decimal("0.01"))

        # Save sale header.
        cursor.execute(
            """
            INSERT INTO sales
                (customer_id, sale_date, sale_status,
                 total_amount, created_by)
            VALUES (%s, CURRENT_TIMESTAMP, 'COMPLETED', %s, %s)
            """,
            (
                customer_id,
                calculated_total,
                session["user_id"]
            )
        )

        sale_id = cursor.lastrowid

        # Save sale items and reduce product stock.
        for line in sale_lines:

            cursor.execute(
                """
                INSERT INTO sale_items
                    (sale_id, product_id, quantity, unit_price)
                VALUES (%s, %s, %s, %s)
                """,
                (
                    sale_id,
                    line["product_id"],
                    line["quantity"],
                    line["unit_price"]
                )
            )

            cursor.execute(
                """
                UPDATE products
                SET quantity = quantity - %s
                WHERE product_id = %s
                  AND is_active = 1
                  AND quantity >= %s
                """,
                (
                    line["quantity"],
                    line["product_id"],
                    line["quantity"]
                )
            )

            if cursor.rowcount != 1:
                raise ValueError(
                    f"Stock update failed for {line['product_name']}."
                )

            add_history(
                cursor,
                line["product_id"],
                "PRODUCT SOLD",
                (
                    f"Sale ID: {sale_id}; "
                    f"Quantity sold: {line['quantity']}"
                )
            )

        connection.commit()

        return jsonify({
            "status": "success",
            "message": "Sale completed successfully!",
            "sale_id": sale_id,
            "total_amount": float(calculated_total),
            "total_items": sum(
                line["quantity"] for line in sale_lines
            )
        }), 201

    except ValueError as error:
        if connection:
            connection.rollback()

        return api_error(error, 400)

    except Exception as error:
        if connection:
            connection.rollback()

        print("Create Sale Error:", error)
        return api_error("Unable to complete sale.", 500)

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


# ------------------------------------------------------------
# START FLASK
# ------------------------------------------------------------

if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=5000,
        debug=True
    )