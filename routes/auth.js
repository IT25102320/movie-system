const express = require('express');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');

const router = express.Router();
const usersFilePath = path.join(__dirname, '../data/users.json');
const JWT_SECRET = 'cine-stream-jwt-secret-12345'; // Use env variable in prod

// Helper function to read users
const readUsers = () => {
    try {
        const data = fs.readFileSync(usersFilePath, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        console.error('Error reading users.json', err);
        return [];
    }
};

// Helper function to write users
const writeUsers = (users) => {
    try {
        fs.writeFileSync(usersFilePath, JSON.stringify(users, null, 2), 'utf8');
    } catch (err) {
        console.error('Error writing users.json', err);
    }
};

// Helper to generate User ID (e.g., U001)
const generateUserId = (users) => {
    if (users.length === 0) return 'U001';
    const lastUser = users[users.length - 1];
    const lastIdNum = parseInt(lastUser.id.substring(1));
    return `U${(lastIdNum + 1).toString().padStart(3, '0')}`;
};

// POST /api/auth/register
router.post('/register', (req, res) => {
    const { fullName, email, password } = req.body;

    if (!fullName || !email || !password) {
        return res.status(400).json({ message: 'All fields are required.' });
    }

    const users = readUsers();

    // Check if user already exists
    if (users.find(u => u.email === email)) {
        return res.status(400).json({ message: 'Email already in use.' });
    }

    // Base64 encode password
    const encodedPassword = Buffer.from(password).toString('base64');

    const newUser = {
        id: generateUserId(users),
        name: fullName,
        email: email,
        password: encodedPassword,
        role: 'REGULAR',
        createdDate: new Date().toISOString().split('T')[0]
    };

    users.push(newUser);
    writeUsers(users);

    res.status(201).json({ message: 'User registered successfully.' });
});

// Middleware to verify JWT
const verifyToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) return res.status(401).json({ message: 'Access denied. No token provided.' });

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(403).json({ message: 'Invalid or expired token.' });
        req.user = user;
        next();
    });
};

// POST /api/auth/login
router.post('/login', (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ message: 'Email and password are required.' });
    }

    const users = readUsers();
    const encodedPassword = Buffer.from(password).toString('base64');

    const user = users.find(u => u.email === email && u.password === encodedPassword);

    if (!user) {
        return res.status(401).json({ message: 'Invalid credentials.' });
    }

    // Generate JWT
    const token = jwt.sign(
        { id: user.id, email: user.email, role: user.role, name: user.name },
        JWT_SECRET,
        { expiresIn: '1h' }
    );

    // Set in session or let client handle token
    req.session.user = { id: user.id, role: user.role };

    res.status(200).json({
        message: 'Login successful.',
        token,
        user: { id: user.id, name: user.name, email: user.email, role: user.role }
    });
});

// GET /api/auth/profile
router.get('/profile', verifyToken, (req, res) => {
    const users = readUsers();
    const user = users.find(u => u.id === req.user.id);

    if (!user) return res.status(404).json({ message: 'User not found.' });

    // Return user without password
    const { password, ...userProfile } = user;
    res.json(userProfile);
});

// PUT /api/auth/update
router.put('/update', verifyToken, (req, res) => {
    const { name, email } = req.body;

    if (!name || !email) {
        return res.status(400).json({ message: 'Name and email are required.' });
    }

    const users = readUsers();
    const userIndex = users.findIndex(u => u.id === req.user.id);

    if (userIndex === -1) return res.status(404).json({ message: 'User not found.' });

    // Check if new email already exists for another user
    if (users.find(u => u.email === email && u.id !== req.user.id)) {
        return res.status(400).json({ message: 'Email already in use.' });
    }

    users[userIndex].name = name;
    users[userIndex].email = email;

    writeUsers(users);

    // Return updated user without password
    const { password, ...updatedProfile } = users[userIndex];
    res.json({ message: 'Profile updated successfully.', user: updatedProfile });
});

// DELETE /api/auth/delete
router.delete('/delete', verifyToken, (req, res) => {
    const users = readUsers();
    const filteredUsers = users.filter(u => u.id !== req.user.id);

    if (users.length === filteredUsers.length) {
        return res.status(404).json({ message: 'User not found.' });
    }

    writeUsers(filteredUsers);

    // Clear session if it exists
    if (req.session) {
        req.session.destroy();
    }

    res.json({ message: 'Account deleted successfully.' });
});

// Middleware to verify Admin role
const verifyAdmin = (req, res, next) => {
    if (req.user.role !== 'ADMIN') {
        return res.status(403).json({ message: 'Access denied. Admin role required.' });
    }
    next();
};

// GET /api/auth/users (Admin only)
router.get('/users', verifyToken, verifyAdmin, (req, res) => {
    const users = readUsers();
    // Return users without passwords
    const usersList = users.map(u => {
        const { password, ...userProfile } = u;
        return userProfile;
    });
    res.json(usersList);
});

// DELETE /api/auth/users/:id (Admin only)
router.delete('/users/:id', verifyToken, verifyAdmin, (req, res) => {
    const userIdToDelete = req.params.id;
    const users = readUsers();

    // Prevent admin from deleting themselves
    if (userIdToDelete === req.user.id) {
        return res.status(400).json({ message: 'Cannot delete your own admin account.' });
    }

    const filteredUsers = users.filter(u => u.id !== userIdToDelete);

    if (users.length === filteredUsers.length) {
        return res.status(404).json({ message: 'User not found.' });
    }

    writeUsers(filteredUsers);
    res.json({ message: 'User deleted successfully.' });
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
    if (req.session) {
        req.session.destroy(err => {
            if (err) return res.status(500).json({ message: 'Could not log out, please try again.' });
            res.clearCookie('connect.sid');
            return res.json({ message: 'Logged out successfully.' });
        });
    } else {
        res.json({ message: 'Logged out successfully.' });
    }
});

module.exports = router;