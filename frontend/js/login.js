
document.addEventListener("DOMContentLoaded", function () {

    const loginForm = document.getElementById("loginForm");
    const usernameInput = document.getElementById("username");
    const passwordInput = document.getElementById("password");
    const loginButton = document.getElementById("loginButton");
    const errorMessage = document.getElementById("errorMessage");
    const successMessage = document.getElementById("successMessage");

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

    loginForm.addEventListener("submit", async function (event) {

        // Prevent normal HTML form submission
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

            const response = await fetch("/api/login", {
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

            const data = await response.json().catch(() => ({}));

            if (!response.ok || data.status !== "success") {

                if (response.status === 401) {
                    throw new Error("Invalid username or password.");
                }

                if (response.status === 404) {
                    throw new Error("Login API not found. Check Flask server.");
                }

                if (response.status === 405) {
                    throw new Error(
                        "Login request method not allowed. Check Flask route."
                    );
                }

                throw new Error(
                    data.message || data.error || "Login failed."
                );
            }

            const user = data.user || data;

            // Save returned login details
            localStorage.setItem("user", JSON.stringify(user));
            localStorage.setItem(
                "username",
                user.username || username
            );

            if (user.role) {
                localStorage.setItem("role", user.role);
            }

            showSuccess("Login successful! Opening dashboard...");

            window.location.href = "/dashboard.html";

        } catch (error) {

            console.error("Login Error:", error);
            showError(error.message || "Unable to connect to server.");

        } finally {

            loginButton.disabled = false;
            loginButton.textContent = "Login";

        }
    });

    usernameInput.addEventListener("input", hideMessages);
    passwordInput.addEventListener("input", hideMessages);

});
