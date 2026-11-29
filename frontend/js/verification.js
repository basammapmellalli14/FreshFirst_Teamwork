
// =====================================
// FRESH FIRST - VERIFICATION PAGE
// =====================================

const API = "";

// =====================================
// SHOW VERIFICATION MESSAGE
// =====================================

function showVerificationMessage(message, isError = false) {

    const result = document.getElementById("verificationResult");

    if (result) {

        result.style.display = "block";
        result.textContent = message;
        result.classList.toggle("error", isError);

    } else {

        alert(message);
    }
}

// =====================================
// CHECK LOGIN SESSION
// =====================================

async function checkVerificationSession() {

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

        showVerificationMessage(
            "Unable to connect to the backend. Please start the server.",
            true
        );

        return false;
    }
}

// =====================================
// SAVE VERIFICATION
// =====================================

async function saveVerification(event) {

    event.preventDefault();

    const productName =
        document.getElementById("productName")?.value.trim() || "";

    const quantityValue =
        document.getElementById("quantity")?.value ?? "";

    const temperatureValue =
        document.getElementById("temperature")?.value ?? "";

    if (
        !productName ||
        quantityValue === "" ||
        temperatureValue === ""
    ) {

        showVerificationMessage(
            "Please enter all required verification details.",
            true
        );

        return;
    }

    const quantity = Number(quantityValue);
    const temperature = Number(temperatureValue);

    if (!Number.isFinite(quantity) || quantity <= 0) {

        showVerificationMessage(
            "Please enter a valid quantity greater than zero.",
            true
        );

        return;
    }

    if (!Number.isFinite(temperature)) {

        showVerificationMessage(
            "Please enter a valid storage temperature.",
            true
        );

        return;
    }

    const verificationData = {
        product_name: productName,
        quantity: quantity,
        temperature: temperature
    };

    const submitButton = event.submitter;

    if (submitButton) {
        submitButton.disabled = true;
    }

    try {

        const response = await fetch(API + "/api/verifications", {

            method: "POST",

            credentials: "include",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(verificationData)

        });

        const data = await response.json();

        if (response.status === 401) {

            window.location.href = "login.html";
            return;
        }

        if (!response.ok || data.status !== "success") {

            throw new Error(
                data.message || "Unable to save verification."
            );
        }

        showVerificationMessage(
            "Verification saved successfully!"
        );

        document.getElementById("verificationForm").reset();

    } catch (error) {

        console.error("Verification error:", error);

        showVerificationMessage(
            error.message || "Unable to save verification.",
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

    const verificationForm =
        document.getElementById("verificationForm");

    if (!verificationForm) return;

    const loggedIn = await checkVerificationSession();

    if (!loggedIn) return;

    verificationForm.addEventListener(
        "submit",
        saveVerification
    );

});
