const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const mongoose = require('mongoose');

const app = express();
const PORT = process.env.PORT || 8086;

// Enable CORS and JSON parsing
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// MongoDB Connection (with serverless-safe connection caching)
const MONGODB_URI = process.env.MONGODB_URI;
let dbConnectionPromise = null;

async function connectToDatabase() {
    if (!MONGODB_URI) {
        throw new Error('MONGODB_URI não está definido nas variáveis de ambiente.');
    }
    if (mongoose.connection.readyState === 1) {
        return mongoose.connection;
    }
    if (!dbConnectionPromise) {
        dbConnectionPromise = mongoose.connect(MONGODB_URI)
            .then((conn) => {
                console.log('Conectado ao MongoDB');
                return conn;
            })
            .catch((err) => {
                dbConnectionPromise = null;
                console.error('Erro ao conectar ao MongoDB:', err);
                throw err;
            });
    }
    return dbConnectionPromise;
}

if (MONGODB_URI) {
    connectToDatabase().catch(() => {});
} else {
    console.warn('Aviso: MONGODB_URI não está definido nas variáveis de ambiente.');
}

// Ensure DB connection on all API routes
app.use('/api', async (req, res, next) => {
    try {
        await connectToDatabase();
        next();
    } catch (err) {
        return res.status(503).json({
            error: MONGODB_URI
                ? 'Erro ao conectar ao banco de dados. Tente novamente.'
                : 'Banco de dados não configurado (MONGODB_URI ausente).'
        });
    }
});

// Mongoose Schemas & Models
const UserSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    username: { type: String, required: true },
    passwordHash: { type: String, required: true },
    salt: { type: String, required: true },
    createdAt: { type: String, required: true }
});
const User = mongoose.model('User', UserSchema);

const SessionSchema = new mongoose.Schema({
    token: { type: String, required: true, unique: true },
    userId: { type: String, required: true },
    username: { type: String, required: true },
    createdAt: { type: Date, default: Date.now, expires: 86400 } // 24h expiração
});
const Session = mongoose.model('Session', SessionSchema);

const NotificationSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    senderId: String,
    senderUsername: String,
    receiverId: String,
    message: String,
    isRead: Boolean,
    createdAt: String
});
const Notification = mongoose.model('Notification', NotificationSchema);

const DataArraySchema = new mongoose.Schema({
    userId: { type: String, required: true, unique: true },
    data: { type: Array, default: [] }
});
const Finance = mongoose.model('Finance', DataArraySchema);
const Accounts = mongoose.model('Accounts', DataArraySchema);
const Customers = mongoose.model('Customers', DataArraySchema);

// Cryptography Helpers
function hashPassword(password, salt) {
    return crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
}

function generateToken() {
    return crypto.randomBytes(32).toString('hex');
}

function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Authentication Middleware
async function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Acesso negado. Token não fornecido.' });
    }

    const token = authHeader.split(' ')[1];

    try {
        const session = await Session.findOne({ token });
        if (!session) {
            return res.status(401).json({ error: 'Sessão expirada ou token inválido. Faça login novamente.' });
        }

        req.userId = session.userId;
        req.username = session.username;
        next();
    } catch (e) {
        console.error('Auth error:', e);
        return res.status(500).json({ error: 'Erro interno de autenticação.' });
    }
}

// ==================================================
// AUTHENTICATION API ROUTES
// ==================================================

// 1. Register User
app.post('/api/auth/register', async (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({ error: 'Usuário e senha são obrigatórios.' });
    }

    const cleanUsername = username.trim().toLowerCase();
    if (cleanUsername.length < 3) {
        return res.status(400).json({ error: 'O nome de usuário deve ter pelo menos 3 caracteres.' });
    }

    if (password.length < 4) {
        return res.status(400).json({ error: 'A senha deve ter pelo menos 4 caracteres.' });
    }

    try {
        // Verificar se usuário existe usando regex case-insensitive (com escape de caracteres especiais)
        const existingUser = await User.findOne({ username: { $regex: new RegExp('^' + escapeRegExp(cleanUsername) + '$', 'i') } });
        if (existingUser) {
            return res.status(409).json({ error: 'Este nome de usuário já está em uso.' });
        }

        const salt = crypto.randomBytes(16).toString('hex');
        const passwordHash = hashPassword(password, salt);

        const newUser = new User({
            id: crypto.randomUUID(),
            username: username.trim(),
            passwordHash,
            salt,
            createdAt: new Date().toISOString()
        });

        await newUser.save();
        res.status(201).json({ success: true, message: 'Usuário cadastrado com sucesso.' });
    } catch (error) {
        console.error('Register error:', error);
        res.status(500).json({ error: 'Erro ao salvar novo usuário no banco de dados.' });
    }
});

// 2. Login User
app.post('/api/auth/login', async (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({ error: 'Usuário e senha são obrigatórios.' });
    }

    const cleanUsername = username.trim().toLowerCase();

    try {
        const user = await User.findOne({ username: { $regex: new RegExp('^' + escapeRegExp(cleanUsername) + '$', 'i') } });
        if (!user) {
            return res.status(401).json({ error: 'Usuário ou senha inválidos.' });
        }

        const verifiedHash = hashPassword(password, user.salt);
        if (verifiedHash !== user.passwordHash) {
            return res.status(401).json({ error: 'Usuário ou senha inválidos.' });
        }

        const token = generateToken();
        const session = new Session({
            token,
            userId: user.id,
            username: user.username
        });
        await session.save();

        res.json({
            success: true,
            token,
            username: user.username
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Erro interno no login.' });
    }
});

// ==================================================
// DATA API ROUTES (Isolated per User)
// ==================================================

// 1. Finance Transactions
app.get('/api/finance/transactions', requireAuth, async (req, res) => {
    try {
        const doc = await Finance.findOne({ userId: req.userId });
        res.json(doc ? doc.data : []);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Erro ao buscar transações financeiras.' });
    }
});

app.post('/api/finance/transactions', requireAuth, async (req, res) => {
    const data = req.body;
    if (Array.isArray(data)) {
        try {
            await Finance.findOneAndUpdate(
                { userId: req.userId },
                { data: data },
                { upsert: true }
            );
            res.json({ success: true, count: data.length });
        } catch (e) {
            console.error(e);
            res.status(500).json({ error: 'Erro ao salvar transações financeiras.' });
        }
    } else {
        res.status(400).json({ error: 'Data must be an array of transactions.' });
    }
});

// 2. Streaming Accounts
app.get('/api/streaming/accounts', requireAuth, async (req, res) => {
    try {
        const doc = await Accounts.findOne({ userId: req.userId });
        res.json(doc ? doc.data : []);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Erro ao buscar contas de streaming.' });
    }
});

app.post('/api/streaming/accounts', requireAuth, async (req, res) => {
    const data = req.body;
    if (Array.isArray(data)) {
        try {
            await Accounts.findOneAndUpdate(
                { userId: req.userId },
                { data: data },
                { upsert: true }
            );
            res.json({ success: true, count: data.length });
        } catch (e) {
            console.error(e);
            res.status(500).json({ error: 'Erro ao salvar contas de streaming.' });
        }
    } else {
        res.status(400).json({ error: 'Data must be an array of accounts.' });
    }
});

// 3. Streaming Customers
app.get('/api/streaming/customers', requireAuth, async (req, res) => {
    try {
        const doc = await Customers.findOne({ userId: req.userId });
        res.json(doc ? doc.data : []);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Erro ao buscar clientes.' });
    }
});

app.post('/api/streaming/customers', requireAuth, async (req, res) => {
    const data = req.body;
    if (Array.isArray(data)) {
        try {
            await Customers.findOneAndUpdate(
                { userId: req.userId },
                { data: data },
                { upsert: true }
            );
            res.json({ success: true, count: data.length });
        } catch (e) {
            console.error(e);
            res.status(500).json({ error: 'Erro ao salvar clientes.' });
        }
    } else {
        res.status(400).json({ error: 'Data must be an array of customers.' });
    }
});

// ==================================================
// NOTIFICATIONS AND MESSAGING API ROUTES
// ==================================================

// 1. Get list of other registered users (safe, no passwords/salts)
app.get('/api/users', requireAuth, async (req, res) => {
    try {
        const users = await User.find({ id: { $ne: req.userId } });
        const otherUsers = users.map(u => ({ id: u.id, username: u.username }));
        res.json(otherUsers);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Erro ao buscar usuários.' });
    }
});

// 2. Get received notifications
app.get('/api/notifications', requireAuth, async (req, res) => {
    try {
        const notifications = await Notification.find({ receiverId: req.userId }).sort({ createdAt: -1 });
        res.json(notifications);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Erro ao buscar notificações.' });
    }
});

// 3. Send notification/message to another user
app.post('/api/notifications', requireAuth, async (req, res) => {
    const { receiverId, message } = req.body;
    if (!receiverId || !message) {
        return res.status(400).json({ error: 'Receiver ID and message are required.' });
    }

    try {
        const receiver = await User.findOne({ id: receiverId });
        if (!receiver) {
            return res.status(404).json({ error: 'Receiver user not found.' });
        }

        const newNotification = new Notification({
            id: crypto.randomUUID(),
            senderId: req.userId,
            senderUsername: req.username,
            receiverId: receiverId,
            message: message,
            isRead: false,
            createdAt: new Date().toISOString()
        });

        await newNotification.save();
        res.status(201).json({ success: true, notification: newNotification });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to save notification.' });
    }
});

// 4. Mark notification as read
app.patch('/api/notifications/:id/read', requireAuth, async (req, res) => {
    const { id } = req.params;
    
    try {
        const notif = await Notification.findOne({ id });
        if (!notif) {
            return res.status(404).json({ error: 'Notification not found.' });
        }

        if (notif.receiverId !== req.userId) {
            return res.status(403).json({ error: 'Unauthorized to access this notification.' });
        }

        notif.isRead = true;
        await notif.save();
        
        res.json({ success: true, notification: notif });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to update notification.' });
    }
});

// Serve Static Frontend Files (Não afeta a Vercel, mas é útil para testar local)
app.use(express.static(__dirname));

// Conditionally listen if not in production (Vercel uses module.exports)
if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
    app.listen(PORT, () => {
        console.log(`==================================================`);
        console.log(`SERVIDOR INICIADO COM SUCESSO!`);
        console.log(`Acesse: http://localhost:${PORT}`);
        console.log(`==================================================`);
    });
}

// Export for Vercel Serverless Functions
module.exports = app;
