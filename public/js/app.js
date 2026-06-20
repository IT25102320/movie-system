// Frontend Helper functions

// Constants
const API_URL = '/api/auth';

// Utility to get JWT token
function getToken() {
    return localStorage.getItem('token');
}

// Utility to set JWT token
function setToken(token) {
    localStorage.setItem('token', token);
}

// Utility to remove JWT token
function removeToken() {
    localStorage.removeItem('token');
}

// Utility to handle API requests
async function apiRequest(endpoint, method = 'GET', body = null) {
    const headers = {
        'Content-Type': 'application/json'
    };

    const token = getToken();
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }

    const options = {
        method,
        headers
    };

    if (body) {
        options.body = JSON.stringify(body);
    }

    try {
        const response = await fetch(`${API_URL}${endpoint}`, options);
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || 'Something went wrong');
        }

        return data;
    } catch (error) {
        throw error;
    }
}

// Utility to show messages
function showMessage(elementId, message, isError = true) {
    const el = document.getElementById(elementId);
    if (el) {
        el.textContent = message;
        el.className = `message ${isError ? 'error' : 'success'}`;
        el.style.display = 'block';

        // Hide after 5 seconds
        setTimeout(() => {
            el.style.display = 'none';
        }, 5000);
    }
}

// Ensure user is logged in
function requireAuth() {
    const token = getToken();
    if (!token) {
        window.location.href = '/login.html';
        return false;
    }
    return true;
}

// Logout function
async function logout() {
    try {
        await apiRequest('/logout', 'POST');
    } catch (e) {
        console.error('Logout error', e);
    } finally {
        removeToken();
        window.location.href = '/login.html';
    }
}

// Export functions to global scope if needed (for vanilla JS modules)
window.appUtils = {
    getToken,
    setToken,
    removeToken,
    apiRequest,
    showMessage,
    requireAuth,
    logout
};