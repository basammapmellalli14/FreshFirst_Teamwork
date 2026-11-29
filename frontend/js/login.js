
// =====================================
// FRESH FIRST - LOGIN
// Backend Integration
// =====================================

document.addEventListener("DOMContentLoaded", function () {

    const loginForm = document.getElementById("loginForm");
    const usernameInput = document.getElementById("username");
    const passwordInput = document.getElementById("password");
    const loginButton = document.getElementById("loginButton");
    const errorMessage = document.getElementById("errorMessage");
    const successMessage = document.getElementById("successMessage");

    const API = "";

    // ---------------------------------
    // MESSAGE FUNCTIONS
    // ---------------------------------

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

    // ---------------------------------
    // SAFE JSON RESPONSE
    // ---------------------------------

    async function getResponseData(response) {
        try {
            return await response.json();
        } catch (error) {
            return {};
        }
    }

    // ---------------------------------
    // LOGIN FORM
    // ---------------------------------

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

            // STEP 1: SEND LOGIN REQUEST

            const response = await fetch(API + "/api/login", {
                method: "POST",
                credentials: "include",
                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json"
                },
                body: JSON.stringify({
                    username: username,
                    password: password
                })
            });

            const data = await getResponseData(response);

            if (!response.ok || data.status !== "success") {
                throw new Error(
                    data.message || "Login failed. Please try again."
                );
            }

            // STEP 2: VERIFY FLASK SESSION

            const userResponse = await fetch(API + "/api/me", {
                method: "GET",
                credentials: "include",
                headers: {
                    "Accept": "application/json"
                }
            });

            const userData = await getResponseData(userResponse);

            if (!userResponse.ok || userData.status !== "success") {
                throw new Error(
                    userData.message ||
                    "Login successful, but session verification failed."
                );
            }

            // STEP 3: GET AUTHENTICATED USER

            const user = userData.user || data.user;

            if (!user || !user.username) {
                throw new Error("Unable to retrieve logged-in user details.");
            }

            // STEP 4: SAVE DISPLAY INFORMATION

            localStorage.setItem("user", JSON.stringify(user));
            localStorage.setItem("username", user.username);
            localStorage.setItem("role", user.role || "");

            // STEP 5: OPEN DASHBOARD

            showSuccess("Login successful! Opening dashboard...");

            window.location.href = "/dashboard.html";

        } catch (error) {

            console.error("Fresh First Login Error:", error);

            showError(
                error.message ||
                "Unable to connect to the backend. Please check the server."
            );

        } finally {

            loginButton.disabled = false;
            loginButton.textContent = "Login";

        }
    });

    // ---------------------------------
    // CLEAR ERRORS WHEN TYPING
    // ---------------------------------

    usernameInput.addEventListener("input", hideMessages);
    passwordInput.addEventListener("input", hideMessages);

});
