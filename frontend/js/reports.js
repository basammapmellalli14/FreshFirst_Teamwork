
// =====================================
// FRESH FIRST - REPORTS PAGE
// =====================================

let stockRecords = [];

// LOAD REPORTS
document.addEventListener("DOMContentLoaded", function () {
    loadReports();
});

// FETCH REPORT DATA
async function fetchReport(type) {
    const response = await fetch(
        `/api/reports?type=${type}`,
        { credentials: "include" }
    );

    const data = await response.json();

    if (!response.ok || data.status !== "success") {
        throw new Error(data.message || "Unable to load report.");
    }

    return data.records || [];
}

// LOAD ALL REPORTS
async function loadReports() {
    const table = document.getElementById("stockReport");
    const info = document.getElementById("reportInfo");

    try {
        const results = await Promise.allSettled([
            fetchReport("stock"),
            fetchReport("verification"),
            fetchReport("actions")
        ]);

        if (results[0].status === "rejected") {
            throw results[0].reason;
        }

        stockRecords = results[0].value;

        displayStockReport(stockRecords);
        updateStockSummary(stockRecords);

        if (results[1].status === "fulfilled") {
            updateVerificationSummary(results[1].value);
        }

        if (results[2].status === "fulfilled") {
            updateActionSummary(results[2].value);
        }

        if (info) {
            info.textContent =
                "Reports successfully loaded from the Fresh First database.";
        }

    } catch (error) {
        console.error("Reports loading error:", error);

        if (table) {
            table.innerHTML =
                '<tr><td colspan="6">Unable to load stock report. Please check your connection and login.</td></tr>';
        }

        if (info) {
            info.textContent = "Unable to load reports: " + error.message;
        }
    }
}

// CONVERT DATABASE PRODUCT TO REPORT FORMAT
function prepareProduct(record) {
    return {
        name: record.product_name || "",
        category: record.category_name || "",
        quantity: Number(record.quantity) || 0,
        unit: record.unit || "",
        expiryDate: record.expiry_date
            ? String(record.expiry_date).substring(0, 10)
            : "",
        temperature: record.storage_temperature
    };
}

// PRODUCT STATUS - SAME RULES AS STOCK PAGE
function getStatus(product) {
    if (!product.expiryDate) {
        return "WARNING";
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const expiry = new Date(product.expiryDate + "T00:00:00");
    const days = Math.round((expiry - today) / 86400000);

    if (days < 0) {
        return "UNSAFE";
    }

    const limits = {
        Bakery: 2,
        Dairy: 3,
        Fruits: 3,
        Vegetables: 3
    };

    if (days <= (limits[product.category] ?? 3)) {
        return "WARNING";
    }

    const ranges = {
        Bakery: [15, 25],
        Dairy: [2, 8],
        Fruits: [4, 12],
        Vegetables: [4, 12]
    };

    const range = ranges[product.category];

    if (
        range &&
        product.temperature !== "" &&
        product.temperature !== null &&
        product.temperature !== undefined
    ) {
        const temperature = Number(product.temperature);

        if (
            temperature < range[0] ||
            temperature > range[1]
        ) {
            return "WARNING";
        }
    }

    return "SAFE";
}

// CALCULATE DAYS LEFT
function getDaysLeft(expiryDate) {
    if (!expiryDate) return null;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const expiry = new Date(expiryDate + "T00:00:00");

    return Math.round((expiry - today) / 86400000);
}

// SAFE HTML TEXT
function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, function (char) {
        return {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        }[char];
    });
}

// DISPLAY STOCK TABLE
function displayStockReport(records) {
    const table = document.getElementById("stockReport");

    if (!table) return;

    if (!records.length) {
        table.innerHTML =
            '<tr><td colspan="6">No products found.</td></tr>';
        return;
    }

    table.innerHTML = records.map(function (record) {
        const product = prepareProduct(record);
        const status = getStatus(product);

        const statusClass =
            status === "SAFE" ? "safe" :
            status === "WARNING" ? "warning" : "unsafe";

        const quantity =
            product.quantity + " " + escapeHTML(product.unit);

        const temperature =
            product.temperature === null ||
            product.temperature === undefined ||
            product.temperature === ""
                ? "-"
                : escapeHTML(product.temperature) + " °C";

        return `
            <tr>
                <td><strong>${escapeHTML(product.name)}</strong></td>
                <td>${escapeHTML(product.category)}</td>
                <td>${quantity}</td>
                <td>${escapeHTML(product.expiryDate || "-")}</td>
                <td>${temperature}</td>
                <td>
                    <span class="status ${statusClass}">
                        ${status}
                    </span>
                </td>
            </tr>
        `;
    }).join("");
}

// UPDATE STOCK SUMMARY AND DONUT CHART
function updateStockSummary(records) {
    let totalQuantity = 0;
    let nearExpiry = 0;
    let expired = 0;

    let safe = 0;
    let warning = 0;
    let unsafe = 0;

    records.forEach(function (record) {
        const product = prepareProduct(record);
        const status = getStatus(product);
        const days = getDaysLeft(product.expiryDate);

        totalQuantity += product.quantity;

        if (days !== null && days < 0) {
            expired++;
        } else if (
            days !== null &&
            days <= ({
                Bakery: 2,
                Dairy: 3,
                Fruits: 3,
                Vegetables: 3
            }[product.category] ?? 3)
        ) {
            nearExpiry++;
        }

        if (status === "SAFE") safe++;
        else if (status === "WARNING") warning++;
        else unsafe++;
    });

    setText("totalProducts", records.length);
    setText("totalQuantity", totalQuantity);
    setText("nearExpiry", nearExpiry);
    setText("expired", expired);

    setText("healthTotal", records.length);
    setText("safeCount", safe);
    setText("warningCount", warning);
    setText("unsafeCount", unsafe);

    const total = records.length || 1;
    const safeDegrees = safe / total * 360;
    const warningDegrees = (safe + warning) / total * 360;

    const donut = document.getElementById("donut");

    if (donut) {
        donut.style.background = `
            conic-gradient(
                #36ad75 0deg ${safeDegrees}deg,
                #e6aa35 ${safeDegrees}deg ${warningDegrees}deg,
                #df5555 ${warningDegrees}deg 360deg
            )
        `;
    }
}

// UPDATE VERIFICATION SUMMARY
function updateVerificationSummary(records) {
    let safe = 0;
    let warning = 0;
    let unsafe = 0;

    records.forEach(function (record) {
        const status = String(record.status || "").toUpperCase();

        if (status === "SAFE") safe++;
        else if (status === "WARNING") warning++;
        else if (status === "UNSAFE") unsafe++;
    });

    setText("totalVerifications", records.length);
    setText("safeVerifications", safe);
    setText("warningVerifications", warning);
    setText("unsafeVerifications", unsafe);
}

// UPDATE ACTION SUMMARY
function updateActionSummary(records) {
    let pending = 0;
    let progress = 0;
    let completed = 0;

    records.forEach(function (record) {
        const status = String(record.status || "").toUpperCase();

        if (status === "PENDING") pending++;
        else if (
            status === "IN PROGRESS" ||
            status === "IN_PROGRESS"
        ) progress++;
        else if (status === "COMPLETED") completed++;
    });

    setText("totalActions", records.length);
    setText("pendingActions", pending);
    setText("progressActions", progress);
    setText("completedActions", completed);
}

// UPDATE PAGE TEXT
function setText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}

// DOWNLOAD STOCK REPORT AS CSV
function exportStock() {
    if (!stockRecords.length) {
        alert("No stock records available to download.");
        return;
    }

    const headings = [
        "Product",
        "Category",
        "Quantity",
        "Unit",
        "Expiry Date",
        "Storage Temperature",
        "Status"
    ];

    const rows = stockRecords.map(function (record) {
        const product = prepareProduct(record);

        return [
            product.name,
            product.category,
            product.quantity,
            product.unit,
            product.expiryDate,
            product.temperature ?? "",
            getStatus(product)
        ];
    });

    function csvValue(value) {
        return '"' + String(value ?? "").replace(/"/g, '""') + '"';
    }

    const csv = [
        headings,
        ...rows
    ].map(row => row.map(csvValue).join(",")).join("\r\n");

    const blob = new Blob(
        ["\uFEFF" + csv],
        { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "FreshFirst_Stock_Report.csv";

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    URL.revokeObjectURL(url);
}
