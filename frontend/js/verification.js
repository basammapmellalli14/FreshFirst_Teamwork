
// =====================================
// FRESH FIRST - VERIFICATION PAGE
// =====================================

const API = "";

let products = [];
let records = [];
let currentUser = null;

// =====================================
// API HELPER
// =====================================

async function apiRequest(url, options = {}) {
    const response = await fetch(API + url, {
        credentials: "include",
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        }
    });

    const data = await response.json().catch(() => ({}));

    if (response.status === 401 || response.status === 403) {
        window.location.href = "login.html";
        throw new Error("Your session has expired. Please login again.");
    }

    if (!response.ok || data.status === "error") {
        throw new Error(data.message || "Request failed.");
    }

    return data;
}

// =====================================
// SHOW MESSAGE
// =====================================

function showMessage(message, isError = false) {
    const box = document.getElementById("verificationMessage");

    if (box) {
        box.textContent = message;
        box.style.color = isError ? "#dc2626" : "#15803d";
        box.style.marginTop = "12px";
    }
}

// =====================================
// SHOW VERIFICATION RESULT
// =====================================

function showResult(message, status = "") {
    const box = document.getElementById("verificationResult");

    if (!box) return;

    box.className = "result";

    if (status) {
        box.classList.add(status.toLowerCase());
    }

    box.textContent = message;
}

// =====================================
// SESSION
// =====================================

async function checkSession() {
    try {
        const data = await apiRequest("/api/me");

        if (data.status !== "success" || !data.user) {
            window.location.href = "login.html";
            return false;
        }

        currentUser = data.user;

        localStorage.setItem("user", JSON.stringify(currentUser));
        localStorage.setItem("freshFirstUser", JSON.stringify(currentUser));
        localStorage.setItem("username", currentUser.username || "");
        localStorage.setItem("role", currentUser.role || "");

        loadUserProfile();
        return true;

    } catch (error) {
        console.error("Session error:", error);
        showMessage("Unable to check login session. Please start the backend.", true);
        return false;
    }
}

// =====================================
// PROFILE
// =====================================

function loadUserProfile() {
    if (!currentUser) return;

    const name =
        currentUser.full_name ||
        currentUser.name ||
        currentUser.username ||
        "User";

    const role = currentUser.role || "USER";

    document.getElementById("profileName").textContent = name;
    document.getElementById("profileRole").textContent = role;
    document.getElementById("dropdownName").textContent = name;
    document.getElementById("dropdownRole").textContent = role;
    document.getElementById("avatar").textContent =
        name.charAt(0).toUpperCase();
}

// =====================================
// PROFILE DROPDOWN
// =====================================

function setupProfileDropdown() {
    const trigger = document.getElementById("profileTrigger");
    const container = document.getElementById("profileContainer");
    const dropdown = document.getElementById("profileDropdown");

    if (!trigger || !container || !dropdown) return;

    trigger.addEventListener("click", function (event) {
        event.stopPropagation();
        dropdown.classList.toggle("show");
    });

    document.addEventListener("click", function (event) {
        if (!container.contains(event.target)) {
            dropdown.classList.remove("show");
        }
    });
}

// =====================================
// LOGOUT
// =====================================

async function logout() {
    if (!confirm("Are you sure you want to logout?")) return;

    try {
        await fetch(API + "/api/logout", {
            method: "POST",
            credentials: "include"
        });
    } catch (error) {
        console.error("Logout error:", error);
    }

    localStorage.removeItem("user");
    localStorage.removeItem("freshFirstUser");
    localStorage.removeItem("username");
    localStorage.removeItem("role");

    window.location.href = "login.html";
}

// =====================================
// LOAD PRODUCTS
// =====================================

async function loadProducts() {
    const select = document.getElementById("productSelect");

    select.innerHTML = '<option value="">Loading products...</option>';

    try {
        let data;
        try {
            data = await apiRequest("/api/products");
        } catch (primaryError) {
            console.warn("/api/products failed, falling back to /api/priority:", primaryError.message);
            data = await apiRequest("/api/priority");
        }

        products = Array.isArray(data)
            ? data
            : (data.products || data.data || []);

        products = products.filter(product =>
            product.is_active === undefined ||
            Number(product.is_active) === 1
        );

        if (products.length === 0) {
            select.innerHTML = '<option value="">No products available</option>';
            return;
        }

        select.innerHTML = '<option value="">Select product</option>';

        products.forEach(product => {
            const id = product.product_id ?? product.id;
            const name = product.product_name ?? product.name;
            const category = product.category_name ?? product.category ?? "";

            if (id === undefined || !name) return;

            const option = document.createElement("option");
            option.value = id;
            option.textContent = category ? `${name} (${category})` : name;
            select.appendChild(option);
        });

    } catch (error) {
        console.error("Product loading error:", error);
        select.innerHTML = '<option value="">Unable to load products</option>';
        showMessage(error.message, true);
    }

    updateSummary();
}

// =====================================
// LOAD VERIFICATION RECORDS
// =====================================

async function loadRecords() {
    const tbody = document.getElementById("verificationTable");

    tbody.innerHTML =
        '<tr><td colspan="7" class="empty">Loading records...</td></tr>';

    try {
        const data = await apiRequest("/api/verifications");

        records = Array.isArray(data)
            ? data
            : (data.verifications || data.records || data.data || []);

        renderRecords();

    } catch (error) {
        console.error("Verification records error:", error);

        tbody.innerHTML =
            '<tr><td colspan="7" class="empty">Unable to load verification records. Check backend API.</td></tr>';

        showMessage(error.message, true);
        updateSummary();
    }
}

// =====================================
// FORMAT VALUES
// =====================================

function getProductName(record) {
    return record.product_name ||
        record.productName ||
        record.name ||
        "Unknown Product";
}

function getExpiry(record) {
    if (record.expiry_date || record.expiry || record.expiryDate) {
        return record.expiry_date || record.expiry || record.expiryDate;
    }

    const match = products.find(p =>
        Number(p.product_id ?? p.id) === Number(record.product_id)
    );
    return match?.expiry_date || "-";
}

function getVerifiedBy(record) {
    return record.verified_by || record.verifier_name || "-";
}

function getTemperature(record) {
    return record.actual_temperature ??
        record.temperature ??
        record.actualTemp ??
        "-";
}

function getStatus(record) {
    return String(record.status || "UNKNOWN").toUpperCase();
}

function getRemarks(record) {
    return record.remarks || record.reason || "-";
}

function getVerifiedAt(record) {
    return record.verified_at ||
        record.verifiedAt ||
        record.created_at ||
        "-";
}

// =====================================
// ESCAPE HTML
// =====================================

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

// =====================================
// DISPLAY RECORDS
// =====================================

function renderRecords() {
    const tbody = document.getElementById("verificationTable");
    const search = document.getElementById("searchInput")
        .value.trim().toLowerCase();

    const filtered = records.filter(record =>
        getProductName(record).toLowerCase().includes(search)
    );

    if (filtered.length === 0) {
        tbody.innerHTML =
            '<tr><td colspan="7" class="empty">No verification records found.</td></tr>';
        updateSummary();
        return;
    }

    tbody.innerHTML = filtered.map(record => {
        const status = getStatus(record);
        const statusClass = ["SAFE", "WARNING", "UNSAFE"].includes(status)
            ? status.toLowerCase()
            : "";

        return `
            <tr>
                <td><strong>${escapeHTML(getProductName(record))}</strong></td>
                <td>${escapeHTML(getExpiry(record))}</td>
                <td>${escapeHTML(getTemperature(record))} °C</td>
                <td>
                    <span class="status ${statusClass}">
                        ${escapeHTML(status)}
                    </span>
                </td>
                <td>${escapeHTML(getRemarks(record))}</td>
                <td>${escapeHTML(getVerifiedBy(record))}</td>
                <td>${escapeHTML(getVerifiedAt(record))}</td>
            </tr>
        `;
    }).join("");

    updateSummary();
}

// =====================================
// SUMMARY COUNTS
// =====================================

function updateSummary() {
    const counts = {
        SAFE: 0,
        WARNING: 0,
        UNSAFE: 0
    };

    records.forEach(record => {
        const status = getStatus(record);

        if (counts[status] !== undefined) {
            counts[status]++;
        }
    });

    document.getElementById("totalCount").textContent = products.length;
    document.getElementById("safeCount").textContent = counts.SAFE;
    document.getElementById("warningCount").textContent = counts.WARNING;
    document.getElementById("unsafeCount").textContent = counts.UNSAFE;
}

// =====================================
// SAVE VERIFICATION
// =====================================

async function saveVerification(event) {
    event.preventDefault();

    const productId = document.getElementById("productSelect").value;
    const temperatureValue = document.getElementById("actualTemp").value;
    const remarks = document.getElementById("remarks").value.trim();

    if (!productId || temperatureValue === "") {
        showMessage("Please select a product and enter its temperature.", true);
        return;
    }

    const temperature = Number(temperatureValue);

    if (!Number.isFinite(temperature)) {
        showMessage("Please enter a valid temperature.", true);
        return;
    }

    const product = products.find(item =>
        String(item.product_id ?? item.id) === String(productId)
    );

    if (!product) {
        showMessage("Selected product was not found. Refresh the page.", true);
        return;
    }

    const verificationData = {
        product_id: Number(productId),
        product_name: product.product_name ?? product.name,
        quantity: Number(product.quantity || 1),
        actualTemperature: temperature,
        remarks: remarks
    };

    const button = document.getElementById("verifyButton");
    button.disabled = true;
    button.textContent = "Saving...";

    try {
        const data = await apiRequest("/api/verifications", {
            method: "POST",
            body: JSON.stringify(verificationData)
        });

        const resultStatus = String(data.verificationStatus || "SAFE").toUpperCase();
        const resultClass = ["SAFE", "WARNING", "UNSAFE"].includes(resultStatus)
            ? resultStatus.toLowerCase()
            : "safe";

        showResult(
            `${data.message || "Verification saved successfully!"} Status: ${resultStatus}`,
            resultClass
        );

        showMessage("Verification submitted successfully.");

        document.getElementById("verifyForm").reset();

        await loadRecords();

    } catch (error) {
        console.error("Save verification error:", error);
        showMessage(error.message || "Unable to save verification.", true);
    } finally {
        button.disabled = false;
        button.textContent = "Verify Product";
    }
}

// =====================================
// CLEAR FORM
// =====================================

function clearVerificationForm() {
    const result = document.getElementById("verificationResult");

    result.className = "result";
    result.textContent = "";

    showMessage("");
}

// =====================================
// INITIALIZE PAGE
// =====================================

document.addEventListener("DOMContentLoaded", async function () {
    setupProfileDropdown();

    document.getElementById("sidebarLogout")
        .addEventListener("click", logout);

    document.getElementById("profileLogout")
        .addEventListener("click", logout);

    document.getElementById("verifyForm")
        .addEventListener("submit", saveVerification);

    document.getElementById("searchInput")
        .addEventListener("input", renderRecords);

    document.getElementById("verifyForm")
        .addEventListener("reset", clearVerificationForm);

    const loggedIn = await checkSession();

    if (!loggedIn) return;

    await loadProducts();
    await loadRecords();
});
