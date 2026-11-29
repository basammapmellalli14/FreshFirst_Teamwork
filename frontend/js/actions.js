
// =====================================
// FRESH FIRST - SUGGESTED ACTIONS
// =====================================

const API = "";

// =====================================
// SHOW MESSAGE
// =====================================

function showActionMessage(message, isError = false) {

    const messageElement = document.getElementById("actionMessage");

    if (messageElement) {

        messageElement.textContent = message;
        messageElement.classList.add("show");
        messageElement.classList.toggle("error", isError);

    } else {

        alert(message);
    }
}

// =====================================
// CHECK LOGIN SESSION
// =====================================

async function checkActionSession() {

    try {

        const response = await fetch(API + "/api/me", {
            method: "GET",
            credentials: "include"
        });

        if (!response.ok) {

            window.location.href = "login.html";
            return false;
        }

        const data = await response.json();

        if (data.status !== "success" || !data.user) {

            window.location.href = "login.html";
            return false;
        }

        localStorage.setItem(
            "user",
            JSON.stringify(data.user)
        );

        localStorage.setItem(
            "username",
            data.user.username || ""
        );

        localStorage.setItem(
            "role",
            data.user.role || ""
        );

        return true;

    } catch (error) {

        console.error("Session error:", error);

        showActionMessage(
            "Unable to connect to the backend. Please start the server.",
            true
        );

        return false;
    }
}

// =====================================
// SAVE SUGGESTED ACTION
// =====================================

async function saveSuggestedAction(event) {

    event.preventDefault();

    const productName =
        document.getElementById("productName")?.value.trim() || "";

    const suggestedAction =
        document.getElementById("suggestedAction")?.value || "";

    const remarks =
        document.getElementById("remarks")?.value.trim() || "";

    if (!productName || !suggestedAction) {

        showActionMessage(
            "Please enter the product name and select an action.",
            true
        );

        return;
    }

    const actionData = {
        product_name: productName,
        suggested_action: suggestedAction,
        remarks: remarks
    };

    const submitButton = event.submitter;

    if (submitButton) {
        submitButton.disabled = true;
    }

    try {

        const response = await fetch(API + "/api/actions", {

            method: "POST",

            credentials: "include",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(actionData)

        });

        const data = await response.json();

        if (response.status === 401) {

            window.location.href = "login.html";
            return;
        }

        if (!response.ok || data.status !== "success") {

            throw new Error(
                data.message || "Unable to save suggested action."
            );
        }

        showActionMessage(
            "Suggested action saved successfully!"
        );

        document.getElementById("actionForm").reset();

    } catch (error) {

        console.error("Action saving error:", error);

        showActionMessage(
            error.message || "Unable to save suggested action.",
            true
        );

    } finally {

        if (submitButton) {
            submitButton.disabled = false;
        }
    }
}

// =====================================
// PAGE INITIALIZATION
// =====================================

document.addEventListener("DOMContentLoaded", async function () {

    const actionForm = document.getElementById("actionForm");

    if (!actionForm) return;

    const loggedIn = await checkActionSession();

    if (!loggedIn) return;

    actionForm.addEventListener(
        "submit",
        saveSuggestedAction
    );

});
