
// =====================================
// FRESH FIRST - LOGIN
// Backend Integration
// =====================================

document.addEventListener("DOMContentLoaded", function () {

    const $ = id => document.getElementById(id);

    const loginForm = $("loginForm");
    const usernameInput = $("username");
    const passwordInput = $("password");
    const togglePasswordButton = $("togglePassword");
    const loginButton = $("loginButton");
    const errorMessage = $("errorMessage");
    const successMessage = $("successMessage");

    const API = "";

    // =====================================
    // MESSAGE FUNCTIONS
    // =====================================

    function showError(message) {
        errorMessage.textContent = message;
        errorMessage.style.display = "block";
        successMessage.style.display = "none";
    }

    function showSuccess(message) {
        successMessage.textContent = message;
        successMessage.style.display = "block";
        errorMessage.style.display = "none";
    }

    function hideMessages() {
        errorMessage.style.display = "none";
        successMessage.style.display = "none";
    }

    // =====================================
    // API RESPONSE
    // =====================================

    async function getResponseData(response) {
        return await response.json().catch(() => ({}));
    }

    // =====================================
    // LOGIN FORM
    // =====================================

    loginForm.addEventListener("submit", async function (event) {

        event.preventDefault();
        hideMessages();

        const username = usernameInput.value.trim();
        const password = passwordInput.value;

        if (!username || !password) {
            showError("Please enter username and password.");
            return;
        }

        loginButton.disabled = true;
        loginButton.textContent = "Logging in...";

        try {

            // STEP 1: LOGIN

            const response = await fetch(API + "/api/login", {
                method: "POST",
                credentials: "include",
                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json"
                },
                body: JSON.stringify({
                    username,
                    password
                })
            });

            const data = await getResponseData(response);

            if (!response.ok || data.status !== "success") {
                throw new Error(
                    data.message || "Invalid username or password."
                );
            }

            // STEP 2: VERIFY SESSION

            const userResponse = await fetch(API + "/api/me", {
                method: "GET",
                credentials: "include",
                headers: {
                    "Accept": "application/json"
                }
            });

            const userData = await getResponseData(userResponse);

            if (!userResponse.ok ||
                userData.status !== "success" ||
                !userData.user) {
                throw new Error(
                    "Login successful, but session verification failed."
                );
            }

            // STEP 3: SAVE USER DETAILS

            const user = userData.user;

            if (!user.username) {
                throw new Error("User information is missing.");
            }

            localStorage.setItem("user", JSON.stringify(user));
            localStorage.setItem("freshFirstUser", JSON.stringify(user));
            localStorage.setItem("username", user.username);
            localStorage.setItem("role", user.role || "");

            // STEP 4: REDIRECT

            showSuccess("Login successful! Opening dashboard...");

            window.location.href = "/dashboard.html";

        } catch (error) {

            console.error("Fresh First Login Error:", error);

            showError(
                error.message ||
                "Unable to connect to the backend."
            );

        } finally {

            loginButton.disabled = false;
            loginButton.textContent = "Login";
        }
    });

    // =====================================
    // SHOW / HIDE PASSWORD
    // =====================================

    if (togglePasswordButton && passwordInput) {
        togglePasswordButton.addEventListener("click", function () {
            const isHidden = passwordInput.type === "password";
            passwordInput.type = isHidden ? "text" : "password";
            togglePasswordButton.textContent = isHidden ? "Hide" : "Show";
            togglePasswordButton.setAttribute(
                "aria-label",
                isHidden ? "Hide password" : "Show password"
            );
            togglePasswordButton.setAttribute("aria-pressed", String(isHidden));
        });
    }

    // =====================================
    // CLEAR ERRORS WHEN TYPING
    // =====================================

    usernameInput.addEventListener("input", hideMessages);
    passwordInput.addEventListener("input", hideMessages);

});
