
// =====================================
// FRESH FIRST - SETTINGS PAGE
// =====================================

const SETTINGS_KEY = "freshFirstSettings";

// GET SAVED SETTINGS
function getSettings() {
    try {
        return JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    } catch (error) {
        return {};
    }
}

// SAVE SETTINGS
function storeSettings(settings) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

// SHOW MESSAGE
function showMessage(id, message, isError = false) {
    const element = document.getElementById(id);

    if (!element) return;

    element.textContent = message;
    element.classList.add("show");
    element.classList.toggle("error", isError);

    setTimeout(() => {
        element.classList.remove("show");
    }, 4000);
}

// LOAD USER INFORMATION
function loadUserInformation() {
    let user = {};

    try {
        user = JSON.parse(localStorage.getItem("user") || "{}");
    } catch (error) {
        console.error("User information error:", error);
    }

    const fullName = user.fullName || user.full_name || "";
    const username = user.username || localStorage.getItem("username") || "";
    const role = user.role || localStorage.getItem("role") || "Not available";

    document.getElementById("fullName").value = fullName;
    document.getElementById("username").value = username;
    document.getElementById("role").value = role;

    document.getElementById("profileName").textContent =
        fullName || username || "User";

    document.getElementById("profileRole").textContent =
        String(role).toUpperCase();

    document.getElementById("avatar").textContent =
        (fullName || username || "U").charAt(0).toUpperCase();
}

// LOAD SETTINGS
function loadSettings() {
    const settings = getSettings();

    document.getElementById("dateFormat").value =
        settings.dateFormat || "DD/MM/YYYY";

    document.getElementById("stockView").value =
        settings.stockView || "all";

    document.getElementById("expiryAlert").checked =
        settings.expiryAlert !== false;

    document.getElementById("temperatureAlert").checked =
        settings.temperatureAlert !== false;

    document.getElementById("priorityAlert").checked =
        settings.priorityAlert !== false;
}

// SAVE PREFERENCES
function savePreferences() {
    const settings = getSettings();

    settings.dateFormat =
        document.getElementById("dateFormat").value;

    settings.stockView =
        document.getElementById("stockView").value;

    storeSettings(settings);

    showMessage(
        "preferenceMessage",
        "Preferences saved successfully."
    );
}

// RESET PREFERENCES
function resetPreferences() {
    if (!confirm("Reset application preferences to default?")) {
        return;
    }

    const settings = getSettings();

    settings.dateFormat = "DD/MM/YYYY";
    settings.stockView = "all";

    storeSettings(settings);

    document.getElementById("dateFormat").value = "DD/MM/YYYY";
    document.getElementById("stockView").value = "all";

    showMessage(
        "preferenceMessage",
        "Preferences reset successfully."
    );
}

// SAVE NOTIFICATIONS
function saveNotifications() {
    const settings = getSettings();

    settings.expiryAlert =
        document.getElementById("expiryAlert").checked;

    settings.temperatureAlert =
        document.getElementById("temperatureAlert").checked;

    settings.priorityAlert =
        document.getElementById("priorityAlert").checked;

    storeSettings(settings);

    showMessage(
        "notificationMessage",
        "Notification settings saved."
    );
}

// PASSWORD CHANGE PLACEHOLDER
function requestPasswordChange() {
    const current = document.getElementById("currentPassword").value;
    const newPassword = document.getElementById("newPassword").value;
    const confirmPassword = document.getElementById("confirmPassword").value;

    if (!current || !newPassword || !confirmPassword) {
        showMessage(
            "passwordMessage",
            "Please fill in all password fields.",
            true
        );
        return;
    }

    if (newPassword.length < 8) {
        showMessage(
            "passwordMessage",
            "Password must contain at least 8 characters.",
            true
        );
        return;
    }

    if (newPassword !== confirmPassword) {
        showMessage(
            "passwordMessage",
            "New passwords do not match.",
            true
        );
        return;
    }

    showMessage(
        "passwordMessage",
        "Password change requires backend API support.",
        true
    );
}

// EXPORT BROWSER DATA
function exportData() {
    const keys = [
        "freshFirstProducts",
        "freshFirstCategories",
        "freshFirstVerifications",
        "freshFirstActions",
        "freshFirstHistory",
        "freshFirstUsers",
        SETTINGS_KEY
    ];

    const backup = {};

    keys.forEach(key => {
        const value = localStorage.getItem(key);

        if (value !== null) {
            try {
                backup[key] = JSON.parse(value);
            } catch (error) {
                backup[key] = value;
            }
        }
    });

    const blob = new Blob(
        [JSON.stringify(backup, null, 4)],
        { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "FreshFirst_Backup.json";

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);

    showMessage(
        "dataMessage",
        "Application backup downloaded."
    );
}

// LOGOUT
async function logout(event) {
    if (event) {
        event.preventDefault();
    }

    try {
        await fetch("/api/logout", {
            method: "POST",
            credentials: "include"
        });
    } catch (error) {
        console.error("Logout error:", error);
    }

    localStorage.removeItem("user");
    localStorage.removeItem("username");
    localStorage.removeItem("role");

    window.location.href = "login.html";
}

// PAGE INITIALIZATION
document.addEventListener("DOMContentLoaded", function () {
    loadUserInformation();
    loadSettings();
});
