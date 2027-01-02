const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const path = require('path');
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

const WhatsappInstanceSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    instanceName: { type: String, required: true, unique: true },
    label: { type: String, default: 'WhatsApp Principal' },
    role: { type: String, default: 'main' }, // main | sender
    status: { type: String, default: 'disconnected' }, // disconnected | connecting | connected
    phoneNumber: { type: String, default: '' },
    qrCode: { type: String, default: '' },
    dailySentCount: { type: Number, default: 0 },
    dailySentDate: { type: String, default: '' },
    lastWebhookEvent: { type: String, default: '' },
    lastWebhookAt: { type: String, default: '' },
    createdAt: { type: String, default: () => new Date().toISOString() },
    updatedAt: { type: String, default: () => new Date().toISOString() }
});
const WhatsappInstance = mongoose.model('WhatsappInstance', WhatsappInstanceSchema);

const WhatsappSuggestionSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    name: { type: String, default: '' },
    phone: { type: String, required: true },
    streamingService: { type: String, default: '' },
    category: { type: String, default: '' },
    planValue: { type: Number, default: 0 },
    purchaseDate: { type: String, default: '' },
    dueDate: { type: String, default: '' },
    status: { type: String, default: 'pending' }, // pending | approved | rejected
    createdAt: { type: String, default: () => new Date().toISOString() }
});
const WhatsappSuggestion = mongoose.model('WhatsappSuggestion', WhatsappSuggestionSchema);

const WhatsappChatLabelSchema = new mongoose.Schema({
    instanceName: { type: String, required: true, index: true },
    remoteJid: { type: String, required: true },
    labels: { type: Array, default: [] },
    updatedAt: { type: String, default: () => new Date().toISOString() }
});
WhatsappChatLabelSchema.index({ instanceName: 1, remoteJid: 1 }, { unique: true });
const WhatsappChatLabel = mongoose.model('WhatsappChatLabel', WhatsappChatLabelSchema);
const labelDefinitionSchema = new mongoose.Schema({
    instanceName: { type: String, required: true },
    labelId: { type: String, required: true },
    name: String,
    receivedAt: String,
    deleted: Boolean
});
labelDefinitionSchema.index({ instanceName: 1, labelId: 1 }, { unique: true });
const WhatsappLabelDefinition = mongoose.model('WhatsappLabelDefinition', labelDefinitionSchema);

const WhatsappContactMetaSchema = new mongoose.Schema({
    instanceName: { type: String, required: true, index: true },
    remoteJid: { type: String, required: true },
    realPhone: { type: String, default: '' },
    displayName: { type: String, default: '' },
    updatedAt: { type: String, default: () => new Date().toISOString() }
});
WhatsappContactMetaSchema.index({ instanceName: 1, remoteJid: 1 }, { unique: true });
const WhatsappContactMeta = mongoose.model('WhatsappContactMeta', WhatsappContactMetaSchema);

const INVALID_PERSON_NAMES = ['cliente', 'desconhecido', 'não informado', 'nao informado', 'usuário', 'usuario', 'contato', 'você', 'voce', 'you'];
function isValidPersonName(val) {
    const s = String(val || '').trim();
    return Boolean(s && !/^\d+$/.test(s) && !/[∙•·]/.test(s) && !/^\+?\d[\d\s().-]*$/.test(s) && !INVALID_PERSON_NAMES.includes(s.toLowerCase()));
}

const UserSettingsSchema = new mongoose.Schema({
    userId: { type: String, required: true, unique: true },
    pixKey: { type: String, default: '' },
    evolutionApiUrl: { type: String, default: '' },
    evolutionApiKey: { type: String, default: '' },
    updatedAt: { type: String, default: () => new Date().toISOString() }
});
const UserSettings = mongoose.model('UserSettings', UserSettingsSchema);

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

// ==================================================
// WHATSAPP INTEGRATION API ROUTES (Per-User via Evolution API + Gemini)
// ==================================================

function getEvolutionConfig() {
    const baseUrl = (process.env.EVOLUTION_API_URL || '').replace(/\/+$/, '');
    const apiKey = process.env.EVOLUTION_API_KEY || '';
    return { baseUrl, apiKey, isConfigured: Boolean(baseUrl && apiKey), isCustom: false };
}

async function getEvolutionConfigForUser(userId) {
    const globalCfg = getEvolutionConfig();
    if (!userId) return globalCfg;
    try {
        const settings = await UserSettings.findOne({ userId }).lean();
        const customUrl = String(settings?.evolutionApiUrl || '').trim().replace(/\/+$/, '');
        const customKey = String(settings?.evolutionApiKey || '').trim();
        if (customUrl && customKey) {
            return { baseUrl: customUrl, apiKey: customKey, isConfigured: true, isCustom: true };
        }
    } catch {
        // Fallback to global env config
    }
    return globalCfg;
}

async function evolutionRequest(path, { method = 'GET', body, config, userId } = {}) {
    const resolved = config || (userId ? await getEvolutionConfigForUser(userId) : getEvolutionConfig());
    const { baseUrl, apiKey, isConfigured } = resolved;
    if (!isConfigured) {
        const err = new Error('Integração WhatsApp não configurada (configure seu servidor/IP da Evolution API ou EVOLUTION_API_URL / EVOLUTION_API_KEY no servidor).');
        err.statusCode = 503;
        throw err;
    }

    const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
            'Content-Type': 'application/json',
            'apikey': apiKey
        },
        body: body !== undefined ? JSON.stringify(body) : undefined
    });

    const rawText = await response.text();
    let data = {};
    try {
        data = rawText ? JSON.parse(rawText) : {};
    } catch {
        data = { rawText };
    }

    if (!response.ok) {
        const err = new Error(data.message || data.error || `Evolution API HTTP ${response.status}`);
        err.statusCode = response.status;
        err.details = data;
        throw err;
    }
    return data;
}

function getInstanceNameForUser(userId) {
    return `sm_${String(userId).replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

function normalizePhone(jidOrPhone) {
    return String(jidOrPhone || '').split('@')[0].replace(/\D/g, '');
}

function addDaysIso(dateIso, days) {
    const d = new Date(`${dateIso}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

const PLAN_CATALOG = [
    { name: 'Netflix Premium 4K (Tela)', price: 8.00, days: 30, aliases: ['netflix', 'netflix premium'] },
    { name: 'Apple TV (Tela)', price: 2.00, days: 30, aliases: ['apple tv', 'apple'] },
    { name: 'Apple TV + MLS (Tela)', price: 3.00, days: 30, aliases: ['apple tv + mls', 'apple mls'] },
    { name: 'Canva Premium (No seu e-mail)', price: 2.00, days: 30, aliases: ['canva', 'canva premium'] },
    { name: 'Crunchyroll Mega Fan (Tela)', price: 3.00, days: 30, aliases: ['crunchyroll', 'crunchrool', 'crunchroll', 'crunchyrool', 'crunchy'] },
    { name: 'ChatGPT Go (1 Acesso)', price: 8.00, days: 30, aliases: ['chatgpt', 'chatgpt go'] },
    { name: 'ChatGPT Go (No seu e-mail)', price: 12.00, days: 30, aliases: ['chatgpt email'] },
    { name: 'CapCut Mensal (1 Acesso)', price: 9.00, days: 30, aliases: ['capcut'] },
    { name: 'Disney Premium (Tela)', price: 5.00, days: 30, aliases: ['disney', 'disney+'] },
    { name: 'Duolingo Plano Max (1 Acesso)', price: 5.00, days: 30, aliases: ['duolingo'] },
    { name: 'Spotify Premium 3 Meses (1 Acesso)', price: 8.00, days: 90, aliases: ['spotify', 'spotify 3 meses'] },
    { name: 'Deezer Individual', price: 3.00, days: 30, aliases: ['deezer'] },
    { name: 'YouTube Premium 1 Mês (No meu e-mail)', price: 7.00, days: 30, aliases: ['youtube meu email'] },
    { name: 'YouTube Premium 1 Mês (No seu e-mail)', price: 5.00, days: 30, aliases: ['youtube', 'youtube premium'] },
    { name: 'HBO Max c/ Anúncio (Tela)', price: 2.00, days: 30, aliases: ['hbo anuncio', 'hbo c/anuncio'] },
    { name: 'HBO Max (Tela)', price: 4.00, days: 30, aliases: ['hbo', 'hbo max', 'max'] },
    { name: 'HBO Max Platinum (Tela)', price: 5.00, days: 30, aliases: ['hbo platinum', 'max platinum'] },
    { name: 'Paramount Plus + UFC Pass (Tela)', price: 3.00, days: 30, aliases: ['paramount', 'paramount+', 'paramount plus'] },
    { name: 'Sky+ Completa (Tela)', price: 9.00, days: 30, aliases: ['sky', 'sky+', 'sky completa'] },
    { name: 'Prime Video (Tela)', price: 3.00, days: 30, aliases: ['prime', 'prime video'] },
    { name: 'Prime + Premiere + NBA + Paramount + NFL', price: 10.00, days: 30, aliases: ['prime premiere nba'] },
    { name: 'Prime Video s/ Anúncio (Tela)', price: 5.00, days: 30, aliases: ['prime s/anuncio'] },
    { name: 'Prime Video + Paramount (Tela)', price: 7.00, days: 30, aliases: ['prime paramount'] },
    { name: 'Prime + HBO Max (Tela)', price: 7.00, days: 30, aliases: ['prime hbo'] },
    { name: 'Prime Video + HBO Max + Paramount (Tela)', price: 8.00, days: 30, aliases: ['prime hbo paramount'] },
    { name: 'Prime Video + Max + Paramount + Premiere (Tela)', price: 12.00, days: 30, aliases: ['prime max paramount premiere'] },
    { name: 'Prime Video + Premiere (Tela)', price: 6.00, days: 30, aliases: ['prime premiere'] },
    { name: 'Prime Video + 10 Adicionais (Tela)', price: 15.00, days: 30, aliases: ['prime 10 adicionais'] },
    { name: 'Prime Video + NBA + NFL (Tela)', price: 5.00, days: 30, aliases: ['prime nba nfl'] },
    { name: 'Premiere (Tela)', price: 4.00, days: 30, aliases: ['premiere'] },
    { name: 'Telecine (Tela)', price: 3.00, days: 30, aliases: ['telecine'] },
    { name: 'Globoplay + Canais (Tela)', price: 3.00, days: 30, aliases: ['globoplay', 'globoplay canais'] },
    { name: 'Globoplay + Canais + Telecine (Tela)', price: 5.00, days: 30, aliases: ['globoplay telecine'] },
    { name: 'Globoplay + Canais + Premiere (Tela)', price: 6.00, days: 30, aliases: ['globoplay premiere'] },
    { name: 'Globoplay + Cns + Telecine + Premiere (Tela)', price: 8.00, days: 30, aliases: ['globoplay telecine premiere'] },
    { name: 'Globoplay Completa (Tela)', price: 10.00, days: 30, aliases: ['globoplay completa'] },
    { name: 'Claro TV (Tela)', price: 2.00, days: 30, aliases: ['claro', 'claro tv'] },
    { name: 'Claro TV + HBO Max (Tela)', price: 3.00, days: 30, aliases: ['claro hbo', 'claro tv + hbomax'] },
    { name: 'Claro TV + Paramount (Tela)', price: 6.00, days: 30, aliases: ['claro paramount'] },
    { name: 'Claro TV + Premiere (Tela)', price: 5.00, days: 30, aliases: ['claro premiere'] },
    { name: 'Claro TV + HBO Max + Premiere (Tela)', price: 6.00, days: 30, aliases: ['claro hbo premiere'] },
    { name: 'Claro TV + Telecine + Premiere (Tela)', price: 6.00, days: 30, aliases: ['claro telecine'] },
    { name: 'Claro TV + Completa (Tela)', price: 10.00, days: 30, aliases: ['claro completa'] },
    { name: 'IPTV 1 Mês (2 Acessos)', price: 8.00, days: 30, aliases: ['iptv', 'iptv 1 mes'] },
    { name: 'IPTV 3 Meses (2 Acessos)', price: 15.00, days: 90, aliases: ['iptv 3 meses'] },
    { name: 'IPTV 6 Meses (2 Acessos)', price: 25.00, days: 180, aliases: ['iptv 6 meses'] },
    { name: 'IPTV Anual (2 Acessos)', price: 30.00, days: 365, aliases: ['iptv anual'] },
    { name: 'UniTV Mensal (Código)', price: 15.00, days: 30, aliases: ['unitv', 'unitv codigo'] },
    { name: 'UniTV Mensal (Usuário e Senha)', price: 15.00, days: 30, aliases: ['unitv usuario'] },
    { name: 'Viki Rakuten Plus (Tela)', price: 4.00, days: 30, aliases: ['viki', 'rakuten'] },
    { name: 'TV Express Mensal (Código)', price: 15.00, days: 30, aliases: ['tv express'] },
    { name: 'Looke Filmes (Tela)', price: 5.00, days: 30, aliases: ['looke'] },
    { name: 'Mubi (Tela)', price: 5.00, days: 30, aliases: ['mubi'] },
    { name: 'ReelShort (1 Acesso)', price: 15.00, days: 30, aliases: ['reelshort'] },
    { name: 'YouCine (Tela)', price: 15.00, days: 30, aliases: ['youcine'] },
    { name: 'Kocowa Doramas (Tela)', price: 7.00, days: 30, aliases: ['kocowa'] },
    { name: 'Vivo Play (Tela)', price: 5.00, days: 30, aliases: ['vivo', 'vivo play'] },
    { name: 'Vivo Play Completa (Tela)', price: 7.00, days: 30, aliases: ['vivo completa', 'vivo play completa'] },
    { name: 'Zapping Completa (Tela)', price: 10.00, days: 30, aliases: ['zapping'] },
    { name: 'Tufos (1 Acesso)', price: 5.00, days: 30, aliases: ['tufos'] },
    { name: 'Grupos de OnlyFans e Privacy (1 Acesso)', price: 5.00, days: 30, aliases: ['onlyfans', 'privacy'] },
    { name: 'Brasil Paralelo (Tela)', price: 5.00, days: 30, aliases: ['brasil paralelo'] },
    { name: 'Picsart (1 Acesso)', price: 5.00, days: 30, aliases: ['picsart'] },
    { name: 'RecordPlus (Tela)', price: 5.00, days: 30, aliases: ['recordplus', 'record'] },
    { name: 'Combate (Tela)', price: 3.00, days: 30, aliases: ['combate'] }
];

function normalizeMatchText(text) {
    return String(text || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

function matchCatalogPlan(labelText) {
    const clean = normalizeMatchText(labelText);
    if (!clean) return null;

    const exact = PLAN_CATALOG.find(p => normalizeMatchText(p.name) === clean);
    if (exact) return exact;

    let bestPlan = null;
    let bestLen = 0;
    for (const p of PLAN_CATALOG) {
        for (const rawAlias of p.aliases) {
            const alias = normalizeMatchText(rawAlias);
            if (alias && (clean === alias || clean.includes(alias))) {
                if (alias.length > bestLen) {
                    bestLen = alias.length;
                    bestPlan = p;
                }
            }
        }
    }
    return bestPlan;
}

function getPeriodDaysFromLabel(labelText) {
    const lower = String(labelText || '').toLowerCase();
    if (lower.includes('365') || lower.includes('anual') || lower.includes('1 ano') || lower.includes('12 mes')) return { days: 365, category: 'Anual (365d)' };
    if (lower.includes('180') || lower.includes('semestral') || lower.includes('6 mes')) return { days: 180, category: 'Semestral (180d)' };
    if (lower.includes('90') || lower.includes('trimestral') || lower.includes('3 mes')) return { days: 90, category: 'Trimestral (90d)' };
    if (lower.includes('30') || lower.includes('mensal') || lower.includes('1 mes') || lower.includes('1 mês')) return { days: 30, category: 'Mensal (30d)' };
    return null;
}

/**
 * Deterministic extraction from WhatsApp Business labels + PLAN_CATALOG.
 * Supports 30, 90, 180, and 365 day durations.
 */
function extractSubscriptionsFromLabels(chatLabels, todayIso) {
    if (!Array.isArray(chatLabels) || chatLabels.length === 0) return [];

    const ignoredLabels = ['novo cliente', 'novos clientes', 'pendente', 'pago', 'aguardando', 'atendimento', 'finalizado'];
    const periodLabels = [];
    const serviceLabels = [];
    let explicitPeriod = null;

    for (const raw of chatLabels) {
        const clean = String(raw || '').trim();
        if (!clean) continue;
        const lower = clean.toLowerCase();
        if (ignoredLabels.includes(lower)) continue;

        const periodMatch = getPeriodDaysFromLabel(clean);
        const catalogMatch = matchCatalogPlan(clean);

        if (periodMatch && !catalogMatch) {
            explicitPeriod = periodMatch;
            periodLabels.push(periodMatch.category);
        } else {
            serviceLabels.push(clean);
        }
    }

    const targets = serviceLabels.length > 0 ? serviceLabels : periodLabels;

    return targets.map(label => {
        const catalogMatch = matchCatalogPlan(label);
        const days = explicitPeriod ? explicitPeriod.days : (catalogMatch ? catalogMatch.days : 30);
        const category = explicitPeriod
            ? explicitPeriod.category
            : (days === 365 ? 'Anual (365d)' : days === 180 ? 'Semestral (180d)' : days === 90 ? 'Trimestral (90d)' : 'Mensal (30d)');

        return {
            streamingService: catalogMatch ? catalogMatch.name : label,
            category,
            planValue: catalogMatch ? catalogMatch.price : 0,
            purchaseDate: todayIso,
            dueDate: addDaysIso(todayIso, days)
        };
    });
}

async function refreshInstanceState(instance, evoConfig = null) {
    const cfg = evoConfig || await getEvolutionConfigForUser(instance?.userId);
    if (!cfg.isConfigured || !instance?.instanceName) return instance;
    try {
        const stateRes = await evolutionRequest(`/instance/connectionState/${instance.instanceName}`, { config: cfg });
        const state = stateRes?.instance?.state || stateRes?.state;
        if (!['open', 'connecting', 'close', 'closed', 'disconnected'].includes(state)) return instance;
        const mapped = state === 'open' ? 'connected' : (state === 'connecting' ? 'connecting' : 'disconnected');
        let changed = false;
        if (mapped !== instance.status) {
            instance.status = mapped;
            if (mapped === 'connected') instance.qrCode = '';
            changed = true;
        }
        if (mapped === 'connected' && !instance.phoneNumber) {
            const infoRes = await evolutionRequest(`/instance/fetchInstances?instanceName=${encodeURIComponent(instance.instanceName)}`, { config: cfg }).catch(() => null);
            const infoList = Array.isArray(infoRes) ? infoRes : (infoRes ? [infoRes] : []);
            const match = infoList.find(item => (item?.name || item?.instance?.instanceName) === instance.instanceName) || infoList[0];
            const ownerJid = match?.ownerJid || match?.instance?.owner || match?.number || '';
            const phone = normalizePhone(ownerJid);
            if (phone) {
                instance.phoneNumber = phone;
                changed = true;
            }
        }
        if (changed) {
            instance.updatedAt = new Date().toISOString();
            await instance.save();
        }
    } catch {
        // Keep stored status if instance isn't active on Evolution yet
    }
    return instance;
}

// 1. Get all WhatsApp instances & status for current user
app.get('/api/whatsapp/status', requireAuth, async (req, res) => {
    try {
        const evoConfig = await getEvolutionConfigForUser(req.userId);
        const { isConfigured } = evoConfig;
        const instances = await WhatsappInstance.find({ userId: req.userId }).sort({ createdAt: 1, updatedAt: -1 });
        for (const inst of instances) {
            if (!inst.id) {
                inst.id = crypto.randomUUID();
                await inst.save();
            }
            await refreshInstanceState(inst, evoConfig);
        }

        const primary = instances.find(i => i.status === 'connected') || instances[0];
        res.json({
            configured: isConfigured,
            evolutionConfig: {
                isCustom: evoConfig.isCustom,
                baseUrl: evoConfig.isCustom ? evoConfig.baseUrl : '',
                hasApiKey: Boolean(evoConfig.isCustom && evoConfig.apiKey),
                serverDefaultConfigured: getEvolutionConfig().isConfigured
            },
            status: primary ? primary.status : 'disconnected',
            phoneNumber: primary ? primary.phoneNumber : '',
            qrCode: primary && primary.status !== 'connected' ? primary.qrCode : '',
            instances: instances.map(i => ({
                id: i.id,
                instanceName: i.instanceName,
                label: i.label || 'WhatsApp',
                role: i.role || 'main',
                status: i.status,
                phoneNumber: i.phoneNumber || '',
                qrCode: i.status === 'connected' ? '' : (i.qrCode || ''),
                dailySentCount: i.dailySentDate === new Date().toISOString().slice(0, 10) ? (i.dailySentCount || 0) : 0
            }))
        });
    } catch (e) {
        console.error('WhatsApp status error:', e);
        res.status(500).json({ error: 'Erro ao consultar status do WhatsApp.' });
    }
});

// 2. Create/Connect a WhatsApp instance for user (supports multiple instances per userId)
app.post('/api/whatsapp/connect', requireAuth, async (req, res) => {
    const { instanceId, label, role } = req.body || {};
    try {
        const evoConfig = await getEvolutionConfigForUser(req.userId);
        let instance = instanceId
            ? await WhatsappInstance.findOne({ id: instanceId, userId: req.userId })
            : null;

        const existingCount = await WhatsappInstance.countDocuments({ userId: req.userId });
        const instanceName = instance
            ? instance.instanceName
            : (existingCount === 0
                ? getInstanceNameForUser(req.userId)
                : `${getInstanceNameForUser(req.userId)}_${crypto.randomBytes(3).toString('hex')}`);

        const host = req.headers.host;
        const proto = req.headers['x-forwarded-proto'] || 'https';
        const webhookUrl = process.env.APP_BASE_URL
            ? `${process.env.APP_BASE_URL.replace(/\/+$/, '')}/api/whatsapp/webhook`
            : (host ? `${proto}://${host}/api/whatsapp/webhook` : '');

        let qrCode = '';
        let status = 'connecting';
        const webhookSecret = process.env.EVOLUTION_WEBHOOK_SECRET || '';
        const createWebhookUrl = webhookUrl
            ? (webhookSecret ? `${webhookUrl}?secret=${encodeURIComponent(webhookSecret)}` : webhookUrl)
            : '';

        try {
            const created = await evolutionRequest('/instance/create', {
                method: 'POST',
                config: evoConfig,
                body: {
                    instanceName,
                    qrcode: true,
                    integration: 'WHATSAPP-BAILEYS',
                    syncFullHistory: true,
                    ...(createWebhookUrl ? {
                        webhook: {
                            url: createWebhookUrl,
                            byEvents: false,
                            base64: false,
                            events: ['CONNECTION_UPDATE', 'MESSAGES_UPSERT', 'LABELS_ASSOCIATION', 'LABELS_EDIT']
                        }
                    } : {})
                }
            });
            qrCode = created?.qrcode?.base64 || created?.base64 || '';
        } catch (createErr) {
            const connected = await evolutionRequest(`/instance/connect/${instanceName}`, { config: evoConfig });
            qrCode = connected?.base64 || connected?.qrcode?.base64 || '';
            if (connected?.instance?.state === 'open') {
                status = 'connected';
            }
        }

        await evolutionRequest(`/settings/set/${instanceName}`, {
            method: 'POST',
            config: evoConfig,
            body: {
                rejectCall: false,
                groupsIgnore: true,
                alwaysOnline: false,
                readMessages: false,
                readStatus: false,
                syncFullHistory: true
            }
        }).catch(err => console.warn('Settings set warning:', err.message));

        if (webhookUrl) {
            const secret = process.env.EVOLUTION_WEBHOOK_SECRET || '';
            const fullWebhookUrl = secret ? `${webhookUrl}?secret=${encodeURIComponent(secret)}` : webhookUrl;
            const events = ['CONNECTION_UPDATE', 'MESSAGES_UPSERT', 'LABELS_ASSOCIATION', 'LABELS_EDIT'];
            await evolutionRequest(`/webhook/set/${instanceName}`, {
                method: 'POST',
                config: evoConfig,
                body: {
                    webhook: {
                        enabled: true,
                        url: fullWebhookUrl,
                        byEvents: false,
                        base64: false,
                        events
                    }
                }
            }).catch(() => evolutionRequest(`/webhook/set/${instanceName}`, {
                method: 'POST',
                config: evoConfig,
                body: {
                    webhook: {
                        enabled: true,
                        url: fullWebhookUrl,
                        webhookByEvents: false,
                        webhookBase64: false,
                        events
                    }
                }
            })).catch(err => console.warn('Webhook set warning:', err.message));
        }

        const resolvedId = instance?.id || crypto.randomUUID();
        const resolvedLabel = String(label || instance?.label || (existingCount === 0 ? 'WhatsApp Principal' : `WhatsApp ${existingCount + 1}`)).trim();
        const resolvedRole = role === 'sender' || role === 'main' ? role : (instance?.role || (existingCount === 0 ? 'main' : 'sender'));

        await WhatsappInstance.findOneAndUpdate(
            { instanceName },
            {
                id: resolvedId,
                userId: req.userId,
                instanceName,
                label: resolvedLabel,
                role: resolvedRole,
                status,
                qrCode,
                createdAt: instance?.createdAt || new Date().toISOString(),
                updatedAt: new Date().toISOString()
            },
            { upsert: true }
        );

        res.json({ success: true, id: resolvedId, status, qrCode, instanceName, label: resolvedLabel, role: resolvedRole });
    } catch (e) {
        console.error('WhatsApp connect error:', e);
        res.status(e.statusCode || 500).json({ error: e.message || 'Erro ao iniciar conexão com WhatsApp.' });
    }
});

// 3. Disconnect a user's WhatsApp instance
app.post('/api/whatsapp/disconnect', requireAuth, async (req, res) => {
    const { instanceId } = req.body || {};
    try {
        const evoConfig = await getEvolutionConfigForUser(req.userId);
        const query = instanceId ? { id: instanceId, userId: req.userId } : { userId: req.userId };
        const instance = await WhatsappInstance.findOne(query);
        if (!instance) {
            return res.json({ success: true, status: 'disconnected' });
        }

        if (evoConfig.isConfigured) {
            await evolutionRequest(`/instance/logout/${instance.instanceName}`, { method: 'DELETE', config: evoConfig }).catch(() => {});
        }
        instance.status = 'disconnected';
        instance.qrCode = '';
        instance.updatedAt = new Date().toISOString();
        await instance.save();

        res.json({ success: true, status: 'disconnected', id: instance.id });
    } catch (e) {
        console.error('WhatsApp disconnect error:', e);
        res.status(500).json({ error: 'Erro ao desconectar WhatsApp.' });
    }
});

// 3b. Remove a WhatsApp instance from user's list
app.delete('/api/whatsapp/instances/:id', requireAuth, async (req, res) => {
    try {
        const evoConfig = await getEvolutionConfigForUser(req.userId);
        const instance = await WhatsappInstance.findOne({ id: req.params.id, userId: req.userId });
        if (!instance) {
            return res.status(404).json({ error: 'Instância não encontrada.' });
        }
        if (evoConfig.isConfigured) {
            await evolutionRequest(`/instance/logout/${instance.instanceName}`, { method: 'DELETE', config: evoConfig }).catch(() => {});
            await evolutionRequest(`/instance/delete/${instance.instanceName}`, { method: 'DELETE', config: evoConfig }).catch(() => {});
        }
        await WhatsappInstance.deleteOne({ id: instance.id, userId: req.userId });
        res.json({ success: true });
    } catch (e) {
        console.error('WhatsApp delete instance error:', e);
        res.status(500).json({ error: 'Erro ao remover instância.' });
    }
});

// 3c. Force-restart/resync a WhatsApp instance without logging out (pulls fresh labels/chats without re-scanning QR)
app.post('/api/whatsapp/resync', requireAuth, async (req, res) => {
    const { instanceId } = req.body || {};
    try {
        const evoConfig = await getEvolutionConfigForUser(req.userId);
        const query = instanceId ? { id: instanceId, userId: req.userId } : { userId: req.userId, status: 'connected' };
        const instance = await WhatsappInstance.findOne(query);
        if (!instance) {
            return res.status(404).json({ error: 'Instância não encontrada.' });
        }
        try {
            await evolutionRequest(`/instance/restart/${instance.instanceName}`, { method: 'POST', config: evoConfig });
        } catch (err) {
            if (err.statusCode === 404 || err.statusCode === 405) {
                await evolutionRequest(`/instance/restart/${instance.instanceName}`, { method: 'PUT', config: evoConfig });
            } else {
                throw err;
            }
        }
        await new Promise(r => setTimeout(r, 2500));
        await refreshInstanceState(instance, evoConfig);
        res.json({ success: true, status: instance.status, id: instance.id });
    } catch (e) {
        console.error('WhatsApp resync error:', e);
        res.status(e.statusCode || 500).json({ error: e.message || 'Erro ao ressincronizar WhatsApp.' });
    }
});

// 4. Evolution API Webhook receiver (supports both /api/whatsapp/webhook and /api/whatsapp/webhook/:eventPath)
app.post(['/api/whatsapp/webhook', '/api/whatsapp/webhook/*'], async (req, res) => {
    const expectedSecret = process.env.EVOLUTION_WEBHOOK_SECRET;
    if (expectedSecret && req.query.secret !== expectedSecret && req.headers['x-webhook-secret'] !== expectedSecret) {
        return res.status(403).json({ error: 'Invalid webhook secret.' });
    }

    const pathSuffix = req.path.replace(/^\/api\/whatsapp\/webhook\/?/, '');
    const event = (req.body?.event || pathSuffix || '').toLowerCase();
    const instanceName = req.body?.instance || req.body?.data?.instance || '';
    const data = req.body?.data || {};

    try {
        if (instanceName && event) {
            await WhatsappInstance.updateOne(
                { instanceName },
                { $set: { lastWebhookEvent: event, lastWebhookAt: new Date().toISOString() } }
            ).catch(() => {});
        }
        if (event.includes('connection') && instanceName) {
            const state = data.state || data?.instance?.state;
            if (!['open', 'connecting', 'close', 'closed', 'disconnected'].includes(state)) {
                return res.json({ received: true });
            }
            const status = state === 'open' ? 'connected' : (state === 'connecting' ? 'connecting' : 'disconnected');
            await WhatsappInstance.findOneAndUpdate(
                { instanceName },
                {
                    status,
                    qrCode: status === 'connected' ? '' : undefined,
                    updatedAt: new Date().toISOString()
                }
            );
        } else if (event.includes('labels') && event.includes('edit') && instanceName) {
            const rawEdits = Array.isArray(data) ? data : (Array.isArray(data?.labels) ? data.labels : [data]);
            for (const label of rawEdits) {
                const lid = label?.id ?? label?.labelId;
                if (lid == null || (!label.deleted && !label.name?.trim())) continue;
                await WhatsappLabelDefinition.updateOne(
                    { instanceName, labelId: String(lid) },
                    { $set: { name: label.name || '', deleted: Boolean(label.deleted), receivedAt: new Date().toISOString() } },
                    { upsert: true }
                );
            }
        } else if (event.includes('labels') && instanceName) {
            const rawList = Array.isArray(data) ? data : (Array.isArray(data?.associations) ? data.associations : [data]);
            for (const rawItem of rawList) {
                const item = rawItem?.association || rawItem;
                const jid = item?.chatId || item?.remoteJid || item?.key?.remoteJid || '';
                const removed = rawItem?.type === 'remove' || item?.type === 'remove';
                const itemLabelIds = [];
                if (item?.labelId != null && item.labelId !== '') itemLabelIds.push(item.labelId);
                else if (item?.id != null && item.id !== '') itemLabelIds.push(item.id);
                if (Array.isArray(item?.labelIds)) itemLabelIds.push(...item.labelIds);
                if (Array.isArray(item?.labels)) {
                    item.labels.forEach(lb => {
                        const val = typeof lb === 'object' && lb !== null ? (lb.id ?? lb.labelId) : lb;
                        if (val != null && val !== '') itemLabelIds.push(val);
                    });
                }
                if (!jid || itemLabelIds.length === 0) continue;

                const labelKeys = Array.from(new Set(itemLabelIds.map(String)));
                const update = removed
                    ? { $pull: { labels: { $in: labelKeys } }, $set: { updatedAt: new Date().toISOString() } }
                    : { $addToSet: { labels: { $each: labelKeys } }, $set: { updatedAt: new Date().toISOString() } };
                await WhatsappChatLabel.updateOne(
                    { instanceName, remoteJid: jid },
                    update,
                    { upsert: true }
                );
            }
        } else if (event.includes('messages') && instanceName) {
            const msgList = Array.isArray(data) ? data : (Array.isArray(data?.messages) ? data.messages : [data]);
            for (const m of msgList) {
                const key = m?.key || {};
                const jid = String(key.remoteJid || '').trim();
                if (!jid || jid.endsWith('@g.us') || jid === 'status@broadcast') continue;

                const alt = String(key.remoteJidAlt || key.senderPn || '').trim();
                const realPhone = (alt && !alt.endsWith('@lid'))
                    ? normalizePhone(alt)
                    : (jid.endsWith('@s.whatsapp.net') ? normalizePhone(jid) : '');
                const pushName = !key.fromMe ? String(m?.pushName || '').trim() : '';
                const validName = isValidPersonName(pushName) ? pushName : '';

                if (!realPhone && !validName) continue;

                const setFields = { updatedAt: new Date().toISOString() };
                if (realPhone) setFields.realPhone = realPhone;
                if (validName) setFields.displayName = validName;

                await WhatsappContactMeta.updateOne(
                    { instanceName, remoteJid: jid },
                    { $set: setFields },
                    { upsert: true }
                );
            }
        }
        res.json({ received: true });
    } catch (e) {
        console.error('WhatsApp webhook error:', e);
        res.status(500).json({ error: 'Webhook processing failed.' });
    }
});

// 5. List extracted WhatsApp customer suggestions for current user
app.get('/api/whatsapp/suggestions', requireAuth, async (req, res) => {
    try {
        const list = await WhatsappSuggestion.find({ userId: req.userId, status: 'pending' }).sort({ createdAt: -1 });
        res.json(list);
    } catch (e) {
        console.error('WhatsApp suggestions error:', e);
        res.status(500).json({ error: 'Erro ao buscar sugestões do WhatsApp.' });
    }
});

// 6. Sync recent WhatsApp chats and extract customer contracts via Gemini (supports WhatsApp Business labels & saved contacts)
app.post('/api/whatsapp/sync', requireAuth, async (req, res) => {
    try {
        const { instanceId, labelFilter, offset = 0 } = req.body || {};
        const cleanLabelFilter = String(labelFilter || '').trim().toLowerCase();
        const startOffset = Math.max(0, parseInt(offset, 10) || 0);
        const batchSize = 15;

        const evoConfig = await getEvolutionConfigForUser(req.userId);
        const instance = instanceId
            ? await WhatsappInstance.findOne({ id: instanceId, userId: req.userId })
            : (await WhatsappInstance.findOne({ userId: req.userId, status: 'connected', role: 'main' })
                || await WhatsappInstance.findOne({ userId: req.userId, status: 'connected' }));

        if (instance) {
            await refreshInstanceState(instance, evoConfig);
        }
        let webhookWarning = '';
        if (startOffset === 0) {
            // Clean up old pending suggestions created from deleted/unnamed labels (streaming = only digits)
            await WhatsappSuggestion.deleteMany({ userId: req.userId, status: 'pending', streamingService: { $regex: /^\d+$/ } }).catch(() => {});

            // Clean up any duplicate pending suggestions for the same phone + streamingService across different dates
            const existingPending = await WhatsappSuggestion.find({ userId: req.userId, status: 'pending' }).sort({ createdAt: 1 }).lean();
            const seenPendingKeys = new Set();
            const dupIds = [];
            for (const s of existingPending) {
                const p = normalizePhone(s.phone);
                const pKey = p.length >= 8 ? p.slice(-8) : p;
                const svcKey = String(s.streamingService || '').trim().toLowerCase();
                const key = `${pKey}::${svcKey}`;
                if (seenPendingKeys.has(key)) {
                    dupIds.push(s.id);
                } else {
                    seenPendingKeys.add(key);
                }
            }
            if (dupIds.length > 0) {
                await WhatsappSuggestion.deleteMany({ userId: req.userId, id: { $in: dupIds } }).catch(() => {});
            }
        }
        if (!instance || instance.status !== 'connected') {
            return res.status(400).json({ error: instance?.status === 'connecting'
                ? 'O WhatsApp está conectando. Aguarde e tente extrair novamente.'
                : 'Nenhuma sessão conectada disponível para esta extração. Confira o status do WhatsApp.' });
        }

        if (startOffset === 0) {
            const host = req.headers.host;
            const proto = req.headers['x-forwarded-proto'] || 'https';
            const webhookUrl = process.env.APP_BASE_URL
                ? `${process.env.APP_BASE_URL.replace(/\/+$/, '')}/api/whatsapp/webhook`
                : (host ? `${proto}://${host}/api/whatsapp/webhook` : '');
            if (webhookUrl) {
                const secret = process.env.EVOLUTION_WEBHOOK_SECRET || '';
                const fullWebhookUrl = secret ? `${webhookUrl}?secret=${encodeURIComponent(secret)}` : webhookUrl;
                const events = ['CONNECTION_UPDATE', 'MESSAGES_UPSERT', 'LABELS_ASSOCIATION', 'LABELS_EDIT'];
                await evolutionRequest(`/webhook/set/${instance.instanceName}`, {
                    method: 'POST',
                    config: evoConfig,
                    body: {
                        webhook: {
                            enabled: true,
                            url: fullWebhookUrl,
                            byEvents: false,
                            base64: false,
                            events
                        }
                    }
                }).catch(() => evolutionRequest(`/webhook/set/${instance.instanceName}`, {
                    method: 'POST',
                    config: evoConfig,
                    body: {
                        webhook: {
                            enabled: true,
                            url: fullWebhookUrl,
                            webhookByEvents: false,
                            webhookBase64: false,
                            events
                        }
                    }
                })).catch(() => {
                    webhookWarning = 'Não foi possível confirmar o recebimento de novas alterações de etiquetas. Tente extrair novamente com a sessão atual.';
                });
            }
        }
        const syncStarted = new Date().toISOString();
        let labelsRes;
        if (startOffset === 0) {
            try {
                labelsRes = await evolutionRequest(`/label/syncLabels/${instance.instanceName}`, { config: evoConfig });
                await new Promise(r => setTimeout(r, 600));
            } catch (err) {
                if (err.statusCode !== 404 && err.statusCode !== 405) throw err;
                try {
                    labelsRes = await evolutionRequest(`/label/syncLabels/${instance.instanceName}`, { method: 'POST', config: evoConfig });
                    await new Promise(r => setTimeout(r, 600));
                } catch {
                    labelsRes = await evolutionRequest(`/label/findLabels/${instance.instanceName}`, { config: evoConfig }).catch(() => []);
                    webhookWarning = 'Foram consultadas as etiquetas armazenadas na Evolution API.';
                }
            }
            if (!Array.isArray(labelsRes) && !(Array.isArray(labelsRes?.labels) && labelsRes.labels.length > 0)) {
                labelsRes = await evolutionRequest(`/label/findLabels/${instance.instanceName}`, { config: evoConfig }).catch(() => []);
            }
        } else {
            labelsRes = await evolutionRequest(`/label/findLabels/${instance.instanceName}`, { config: evoConfig }).catch(() => []);
        }
        const chatsRes = await evolutionRequest(`/chat/findChats/${instance.instanceName}`, {
            method: 'POST',
            config: evoConfig,
            body: {}
        });
        const chats = Array.isArray(chatsRes) ? chatsRes : (chatsRes?.chats || []);

        const labelNameById = new Map();
        const readLabels = result => Array.isArray(result) ? result : (result?.labels || []);
        readLabels(labelsRes).forEach(lb => {
            if (lb?.id != null && lb?.name) {
                labelNameById.set(String(lb.id), String(lb.name));
            }
        });
        // Also harvest inline label objects from chats in case findLabels hasn't cached a newly created list yet
        chats.forEach(c => {
            (Array.isArray(c.labels) ? c.labels : []).forEach(lb => {
                if (typeof lb === 'object' && lb !== null && lb.id != null && lb.name) {
                    labelNameById.set(String(lb.id), String(lb.name));
                }
            });
        });

        const contactsRes = await evolutionRequest(`/chat/findContacts/${instance.instanceName}`, {
            method: 'POST',
            config: evoConfig,
            body: {}
        });
        const contactsList = Array.isArray(contactsRes) ? contactsRes : (contactsRes?.contacts || []);
        const contactNameByJid = new Map();
        const savedNameByJid = new Map();
        const knownContactJids = new Set();
        const phoneByJid = new Map();
        const contactByPicKey = new Map();
        const extractPicKey = (url) => {
            if (!url) return '';
            const m = String(url).match(/\/([^/?]+\.(?:jpg|jpeg|png))/i);
            return m ? m[1] : '';
        };
        contactsList.forEach(ct => {
            const cJid = ct.remoteJid || ct.id || '';
            const cLid = ct.lid || '';
            const savedName = (ct.name || '').trim();
            const cName = savedName || ct.pushName || ct.verifiedName || '';
            const cRealPhone = normalizePhone(ct.phoneNumber || ct.remoteJidAlt || '');
            if (cJid.endsWith('@s.whatsapp.net')) {
                const pk = extractPicKey(ct.profilePicUrl);
                const realNum = normalizePhone(cJid);
                if (pk && realNum) {
                    contactByPicKey.set(pk, { phone: realNum, name: cName });
                }
            }
            if (cJid) {
                knownContactJids.add(cJid);
                const cPhone = normalizePhone(cJid);
                if (cPhone) knownContactJids.add(cPhone);
            }
            if (cLid) {
                knownContactJids.add(cLid);
                const lidDigits = normalizePhone(cLid);
                if (lidDigits) knownContactJids.add(lidDigits);
            }
            if (cJid && savedName) {
                savedNameByJid.set(cJid, savedName);
                const cPhone = normalizePhone(cJid);
                if (cPhone) savedNameByJid.set(cPhone, savedName);
            }
            if (cLid && cName) {
                contactNameByJid.set(cLid, cName);
                if (savedName) savedNameByJid.set(cLid, savedName);
            }
            if (cJid && cName) {
                contactNameByJid.set(cJid, cName);
                const cPhone = normalizePhone(cJid);
                if (cPhone) contactNameByJid.set(cPhone, cName);
            }
            if (cJid && cRealPhone) {
                phoneByJid.set(cJid, cRealPhone);
                knownContactJids.add(cRealPhone);
            }
        });

        // Label writes can finish after syncLabels has returned its snapshot.
        const latest = await evolutionRequest(`/label/findLabels/${instance.instanceName}`, { config: evoConfig });
        for (const label of readLabels(latest)) {
            if (label?.id != null && label.name) labelNameById.set(String(label.id), label.name);
        }
        const apiLabels = [...new Set(labelNameById.values())];
        const storedChatLabels = await WhatsappChatLabel.find({ instanceName: instance.instanceName });
        const editedLabels = await WhatsappLabelDefinition.find({ instanceName: instance.instanceName }).lean();
        for (const label of editedLabels) {
            if (!labelNameById.has(label.labelId) || label.receivedAt >= syncStarted) {
                labelNameById.set(label.labelId, label.deleted ? '' : label.name);
            }
        }
        const hasLabelData = c => (Array.isArray(c.labels) && c.labels.length > 0) || (Array.isArray(c.labelIds) && c.labelIds.length > 0);
        if (storedChatLabels.length === 0 && !chats.some(hasLabelData) && !contactsList.some(hasLabelData) && startOffset === 0) {
            return res.status(409).json({
                error: 'Nenhuma associação de etiqueta foi encontrada nas conversas, na agenda ou nos eventos recebidos deste WhatsApp.'
            });
        }
        const storedLabelsByKey = new Map();
        const labelUpdatedAtByKey = new Map();
        const addStoredLabels = (key, labels, updatedAt = '') => {
            if (!key || !Array.isArray(labels) || labels.length === 0) return;
            const prev = storedLabelsByKey.get(key) || [];
            storedLabelsByKey.set(key, Array.from(new Set([...prev, ...labels])));
            if (updatedAt) {
                const ts = new Date(updatedAt).getTime() || 0;
                const prevTs = labelUpdatedAtByKey.get(key) || 0;
                if (ts > prevTs) labelUpdatedAtByKey.set(key, ts);
            }
        };
        storedChatLabels.forEach(doc => {
            if (doc.remoteJid && Array.isArray(doc.labels) && doc.labels.length > 0) {
                addStoredLabels(doc.remoteJid, doc.labels, doc.updatedAt);
                const p = normalizePhone(doc.remoteJid);
                if (p.length >= 8) addStoredLabels(p, doc.labels, doc.updatedAt);
            }
        });
        for (const contact of contactsList) {
            const labels = [
                ...(Array.isArray(contact.labels) ? contact.labels : []),
                ...(Array.isArray(contact.labelIds) ? contact.labelIds : [])
            ];
            for (const key of [contact.remoteJid || contact.id, contact.lid, contact.remoteJidAlt, normalizePhone(contact.phoneNumber)]) {
                addStoredLabels(key, labels);
            }
        }

        const resolveChatLabels = (chat) => {
            const jid = chat.remoteJid || chat.id || '';
            const altJid = chat.remoteJidAlt || '';
            const p = normalizePhone(chat.phoneNumber || altJid || phoneByJid.get(jid) || jid);
            const raw = [
                ...(Array.isArray(chat.labels) ? chat.labels : []),
                ...(Array.isArray(chat.labelIds) ? chat.labelIds : []),
                ...(storedLabelsByKey.get(jid) || []),
                ...(altJid ? (storedLabelsByKey.get(altJid) || []) : []),
                ...(p.length >= 8 ? (storedLabelsByKey.get(p) || []) : [])
            ];
            const systemLabelNames = ['no lidas', 'nao lidas', 'não lidas', 'unread', 'favoritos', 'favorites', 'grupos', 'groups', 'people', 'pessoas'];
            const resolved = raw.map(item => {
                let name = '';
                if (typeof item === 'object' && item !== null) {
                    name = String(item.name || labelNameById.get(String(item.id)) || '').trim();
                } else {
                    const key = String(item ?? '').trim();
                    // Only accept IDs that map to a real, named label in this WhatsApp.
                    // Unknown numeric IDs come from deleted/empty labels and must be ignored.
                    name = labelNameById.has(key)
                        ? String(labelNameById.get(key)).trim()
                        : (/^\d+$/.test(key) ? '' : key);
                }
                if (!name || systemLabelNames.includes(name.toLowerCase())) return '';
                return name;
            }).filter(Boolean);
            return Array.from(new Set(resolved));
        };

        // Only scan real WhatsApp chats (plus contacts/stored label records that have WhatsApp Business labels),
        // so we don't scan 1000+ old phonebook entries that have no conversation.
        const seenJids = new Set();
        const combinedChats = [];
        const getActivityTimestamp = (c) => {
            const jid = c.remoteJid || c.id || '';
            const p = normalizePhone(c.phoneNumber || c.remoteJidAlt || jid);
            const msgTs = (Number(c.conversationTimestamp || 0) * (Number(c.conversationTimestamp || 0) < 1e12 ? 1000 : 1))
                || new Date(c.updatedAt || 0).getTime()
                || 0;
            const lblTs = Math.max(
                labelUpdatedAtByKey.get(jid) || 0,
                p.length >= 8 ? (labelUpdatedAtByKey.get(p) || 0) : 0
            );
            return Math.max(msgTs, lblTs);
        };

        const sortedChats = [...chats].sort((a, b) => getActivityTimestamp(b) - getActivityTimestamp(a));

        sortedChats.forEach(c => {
            const jid = c.remoteJid || c.id || '';
            if ((jid.endsWith('@s.whatsapp.net') || jid.endsWith('@lid')) && jid !== 'status@broadcast') {
                seenJids.add(jid);
                combinedChats.push(c);
            }
        });
        contactsList.forEach(ct => {
            const jid = ct.remoteJid || ct.id || '';
            const hasLabels = (Array.isArray(ct.labels) && ct.labels.length > 0) || storedLabelsByKey.has(jid);
            if ((jid.endsWith('@s.whatsapp.net') || jid.endsWith('@lid')) && jid !== 'status@broadcast' && !seenJids.has(jid) && hasLabels) {
                seenJids.add(jid);
                combinedChats.push({
                    remoteJid: jid,
                    pushName: ct.pushName || ct.name || ct.verifiedName || '',
                    name: ct.name || ct.pushName || ct.verifiedName || '',
                    phoneNumber: ct.phoneNumber || '',
                    remoteJidAlt: ct.remoteJidAlt || '',
                    labels: ct.labels || storedLabelsByKey.get(jid) || []
                });
            }
        });
        storedChatLabels.forEach(doc => {
            const jid = doc.remoteJid || '';
            if ((jid.endsWith('@s.whatsapp.net') || jid.endsWith('@lid')) && jid !== 'status@broadcast' && !seenJids.has(jid) && Array.isArray(doc.labels) && doc.labels.length > 0) {
                seenJids.add(jid);
                combinedChats.push({
                    remoteJid: jid,
                    pushName: contactNameByJid.get(jid) || '',
                    name: savedNameByJid.get(jid) || contactNameByJid.get(jid) || '',
                    phoneNumber: phoneByJid.get(jid) || '',
                    updatedAt: doc.updatedAt || '',
                    labels: doc.labels
                });
            }
        });

        combinedChats.sort((a, b) => getActivityTimestamp(b) - getActivityTimestamp(a));

        const baseCandidates = combinedChats;

        const filteredChats = baseCandidates.filter(c => {
            const labels = resolveChatLabels(c);
            if (labels.length === 0) return false;
            if (cleanLabelFilter) {
                return labels.some(l => l.toLowerCase().includes(cleanLabelFilter));
            }
            return true;
        });

        const todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
        const defaultDueIso = addDaysIso(todayIso, 30);
        const scanLimit = 25;
        const directChats = filteredChats.slice(startOffset, startOffset + scanLimit);
        const nextOffset = startOffset + directChats.length;
        const hasMore = nextOffset < filteredChats.length;

        // Also index existing Customers in MongoDB by phone suffix so known names are reused
        // and removed customers can be re-extracted cleanly
        const custDoc = await Customers.findOne({ userId: req.userId });
        const existingCustomerNameByPhone = new Map();
        const existingCustomerServicesByPhone = new Map();
        if (custDoc && Array.isArray(custDoc.data)) {
            custDoc.data.forEach(c => {
                const p = normalizePhone(c.phone);
                if (p.length >= 8) {
                    const key = p.slice(-8);
                    if (c.name) existingCustomerNameByPhone.set(key, String(c.name).trim());
                    if (!existingCustomerServicesByPhone.has(key)) {
                        existingCustomerServicesByPhone.set(key, new Set());
                    }
                    const svcSet = existingCustomerServicesByPhone.get(key);
                    if (c.streamingService) svcSet.add(String(c.streamingService).trim().toLowerCase());
                    if (Array.isArray(c.subscriptions)) {
                        c.subscriptions.forEach(s => {
                            if (s?.streamingService) svcSet.add(String(s.streamingService).trim().toLowerCase());
                        });
                    }
                }
            });
        }

        const contactMetas = await WhatsappContactMeta.find({ instanceName: instance.instanceName });
        const metaPhoneByJid = new Map();
        const metaNameByJid = new Map();
        const metaNameByPhone = new Map();
        contactMetas.forEach(meta => {
            if (meta.remoteJid && meta.realPhone) {
                metaPhoneByJid.set(meta.remoteJid, meta.realPhone);
            }
            if (meta.displayName && isValidPersonName(meta.displayName)) {
                if (meta.remoteJid) metaNameByJid.set(meta.remoteJid, meta.displayName);
                if (meta.realPhone && meta.realPhone.length >= 8) {
                    metaNameByPhone.set(meta.realPhone, meta.displayName);
                    metaNameByPhone.set(meta.realPhone.slice(-8), meta.displayName);
                }
            }
        });

        let createdCount = 0;
        let chatsWithLabels = 0;

        // Resolve @lid phones and message pushNames in parallel chunks of 8
        const preparedChats = [];
        for (let i = 0; i < directChats.length; i += 8) {
            const chunk = directChats.slice(i, i + 8);
            const resolvedChunk = await Promise.all(chunk.map(async (chat) => {
                const jid = chat.remoteJid || chat.id;
                const lastMsgAlt = chat.lastMessage?.key?.remoteJidAlt || chat.lastMessage?.key?.senderPn || '';
                const phone = normalizePhone(
                    chat.phoneNumber
                    || chat.remoteJidAlt
                    || (lastMsgAlt && !lastMsgAlt.endsWith('@lid') ? lastMsgAlt : '')
                    || metaPhoneByJid.get(jid)
                    || phoneByJid.get(jid)
                    || jid
                );
                const lastMsgPush = !chat.lastMessage?.key?.fromMe ? chat.lastMessage?.pushName : '';
                const rawCandidates = [
                    savedNameByJid.get(jid),
                    savedNameByJid.get(phone),
                    metaNameByJid.get(jid),
                    chat.name,
                    chat.pushName,
                    lastMsgPush,
                    contactNameByJid.get(jid),
                    contactNameByJid.get(phone),
                    phone.length >= 8 ? metaNameByPhone.get(phone.slice(-8)) : ''
                ];
                let resolvedPhone = phone;
                let resolvedName = String(rawCandidates.find(isValidPersonName) || '').trim();
                const chatLabels = resolveChatLabels(chat);
                const isLidJid = String(jid).endsWith('@lid');
                const lidDigits = isLidJid ? normalizePhone(jid) : '';
                let needRealPhone = isLidJid && !metaPhoneByJid.has(jid) && !(lastMsgAlt && !lastMsgAlt.endsWith('@lid'));

                // Match @lid chats against real @s.whatsapp.net contacts via unique profile photo filename
                if (needRealPhone && contactByPicKey.size > 0) {
                    let picHit = null;
                    const chatPicKey = extractPicKey(chat.profilePicUrl);
                    if (chatPicKey) picHit = contactByPicKey.get(chatPicKey) || null;
                    if (!picHit) {
                        const prof = await evolutionRequest(`/chat/fetchProfile/${instance.instanceName}`, {
                            method: 'POST',
                            config: evoConfig,
                            body: { number: jid }
                        }).catch(() => null);
                        const profPicKey = extractPicKey(prof?.picture);
                        if (profPicKey) picHit = contactByPicKey.get(profPicKey) || null;
                    }
                    if (picHit && picHit.phone) {
                        resolvedPhone = picHit.phone;
                        needRealPhone = false;
                        if (!isValidPersonName(resolvedName) && isValidPersonName(picHit.name)) {
                            resolvedName = String(picHit.name).trim();
                        }
                        const cacheFields = { realPhone: resolvedPhone, updatedAt: new Date().toISOString() };
                        if (isValidPersonName(resolvedName)) cacheFields.displayName = resolvedName;
                        await WhatsappContactMeta.updateOne(
                            { instanceName: instance.instanceName, remoteJid: jid },
                            { $set: cacheFields },
                            { upsert: true }
                        ).catch(() => {});
                    }
                }

                if (!isValidPersonName(resolvedName) || needRealPhone) {
                    const msgsRes = await evolutionRequest(`/chat/findMessages/${instance.instanceName}`, {
                        method: 'POST',
                        config: evoConfig,
                        body: { where: { key: { remoteJid: jid } }, limit: 6 }
                    }).catch(() => []);
                    const rawMsgs = Array.isArray(msgsRes) ? msgsRes : (msgsRes?.messages?.records || msgsRes?.records || []);
                    let discoveredPhone = '';
                    let discoveredName = '';
                    for (const m of rawMsgs) {
                        const alt = m?.key?.remoteJidAlt || m?.key?.senderPn || '';
                        if (alt && !alt.endsWith('@lid')) {
                            discoveredPhone = normalizePhone(alt);
                            resolvedPhone = discoveredPhone;
                        }
                        if (!isValidPersonName(resolvedName) && !m?.key?.fromMe && isValidPersonName(m?.pushName)) {
                            discoveredName = String(m.pushName).trim();
                            resolvedName = discoveredName;
                        }
                        if (isValidPersonName(resolvedName) && !needRealPhone) break;
                    }
                    if (discoveredPhone || discoveredName) {
                        const cacheFields = { updatedAt: new Date().toISOString() };
                        if (discoveredPhone) cacheFields.realPhone = discoveredPhone;
                        if (discoveredName) cacheFields.displayName = discoveredName;
                        await WhatsappContactMeta.updateOne(
                            { instanceName: instance.instanceName, remoteJid: jid },
                            { $set: cacheFields },
                            { upsert: true }
                        ).catch(() => {});
                    }
                }

                if (!isValidPersonName(resolvedName) && resolvedPhone) {
                    const byResolvedPhone = [
                        savedNameByJid.get(resolvedPhone),
                        contactNameByJid.get(resolvedPhone),
                        metaNameByPhone.get(resolvedPhone),
                        resolvedPhone.length >= 8 ? metaNameByPhone.get(resolvedPhone.slice(-8)) : '',
                        resolvedPhone.length >= 8 ? existingCustomerNameByPhone.get(resolvedPhone.slice(-8)) : ''
                    ].find(isValidPersonName);
                    if (byResolvedPhone) {
                        resolvedName = String(byResolvedPhone).trim();
                    }
                }

                if (lidDigits && resolvedPhone && resolvedPhone !== lidDigits) {
                    const upgradeFields = { phone: resolvedPhone };
                    if (isValidPersonName(resolvedName)) upgradeFields.name = resolvedName;
                    await WhatsappSuggestion.updateMany(
                        { userId: req.userId, status: 'pending', phone: lidDigits },
                        { $set: upgradeFields }
                    ).catch(() => {});
                }

                return {
                    cleanName: isValidPersonName(resolvedName) ? resolvedName : '',
                    resolvedPhone,
                    chatLabels
                };
            }));
            preparedChats.push(...resolvedChunk);
        }

        for (const item of preparedChats) {
            const { cleanName, resolvedPhone, chatLabels } = item;
            if (chatLabels.length === 0) continue;
            chatsWithLabels++;

            const subs = chatLabels.length > 0
                ? extractSubscriptionsFromLabels(chatLabels, todayIso)
                : [{
                    streamingService: '',
                    category: 'Mensal (30d)',
                    planValue: 0,
                    purchaseDate: todayIso,
                    dueDate: defaultDueIso
                }];

            for (const sub of subs) {
                const phoneKey = resolvedPhone.length >= 8 ? resolvedPhone.slice(-8) : '';
                const pendingQuery = phoneKey
                    ? {
                        userId: req.userId,
                        streamingService: sub.streamingService,
                        status: 'pending',
                        $or: [
                            { phone: resolvedPhone },
                            { phone: { $regex: new RegExp(`${escapeRegExp(phoneKey)}$`) } }
                        ]
                    }
                    : {
                        userId: req.userId,
                        phone: resolvedPhone,
                        streamingService: sub.streamingService,
                        status: 'pending'
                    };
                const pendingExists = await WhatsappSuggestion.findOne(pendingQuery);
                if (pendingExists) continue;

                const existingSvcs = phoneKey ? existingCustomerServicesByPhone.get(phoneKey) : null;
                if (existingSvcs && existingSvcs.has(String(sub.streamingService || '').trim().toLowerCase())) {
                    continue;
                }

                await WhatsappSuggestion.create({
                    id: crypto.randomUUID(),
                    userId: req.userId,
                    name: cleanName,
                    phone: resolvedPhone,
                    streamingService: sub.streamingService,
                    category: sub.category,
                    planValue: sub.planValue,
                    purchaseDate: sub.purchaseDate,
                    dueDate: sub.dueDate,
                    status: 'pending',
                    createdAt: new Date().toISOString()
                });
                createdCount++;
            }
        }

        const pending = await WhatsappSuggestion.find({ userId: req.userId, status: 'pending' }).sort({ createdAt: -1 });
        res.json({
            success: true,
            added: createdCount,
            webhookWarning,
            labelSync: startOffset === 0 ? {
                apiLabels,
                edits: editedLabels.filter(label => label.receivedAt >= syncStarted).length,
                links: storedChatLabels.filter(chat => chat.updatedAt >= syncStarted).length,
                storedLinksTotal: storedChatLabels.length,
                lastWebhookEvent: instance.lastWebhookEvent || '',
                lastWebhookAt: instance.lastWebhookAt || ''
            } : null,
            knownLabels: [...new Set([...labelNameById.values()].filter(Boolean))],
            associatedLabels: [...new Set(baseCandidates.flatMap(resolveChatLabels))],
            chatsChecked: directChats.length,
            chatsWithMessages: chatsWithLabels,
            totalChats: filteredChats.length,
            nextOffset,
            hasMore,
            suggestions: pending
        });
    } catch (e) {
        console.error('WhatsApp sync error:', e);
        res.status(e.statusCode || 500).json({ error: e.message || 'Erro ao sincronizar conversas do WhatsApp.' });
    }
});

// 6b. List most recent WhatsApp direct chats (fallback when Evolution doesn't sync new labels)
app.post('/api/whatsapp/recent-chats', requireAuth, async (req, res) => {
    try {
        const evoConfig = await getEvolutionConfigForUser(req.userId);
        const { instanceId, limit = 25 } = req.body || {};
        const maxChats = Math.min(50, Math.max(5, parseInt(limit, 10) || 25));

        const instance = instanceId
            ? await WhatsappInstance.findOne({ id: instanceId, userId: req.userId })
            : (await WhatsappInstance.findOne({ userId: req.userId, status: 'connected', role: 'main' })
                || await WhatsappInstance.findOne({ userId: req.userId, status: 'connected' }));

        if (instance) await refreshInstanceState(instance, evoConfig);
        if (!instance || instance.status !== 'connected') {
            return res.status(400).json({ error: 'Nenhuma sessão de WhatsApp conectada.' });
        }

        const [chatsRes, contactsRes, contactMetas, custDoc, pendingList] = await Promise.all([
            evolutionRequest(`/chat/findChats/${instance.instanceName}`, { method: 'POST', config: evoConfig, body: {} }),
            evolutionRequest(`/chat/findContacts/${instance.instanceName}`, { method: 'POST', config: evoConfig, body: {} }).catch(() => []),
            WhatsappContactMeta.find({ instanceName: instance.instanceName }).lean(),
            Customers.findOne({ userId: req.userId }).lean(),
            WhatsappSuggestion.find({ userId: req.userId, status: 'pending' }).lean()
        ]);

        const chats = Array.isArray(chatsRes) ? chatsRes : (chatsRes?.chats || []);
        const contactsList = Array.isArray(contactsRes) ? contactsRes : (contactsRes?.contacts || []);

        const nameByKey = new Map();
        const phoneByJid = new Map();
        contactsList.forEach(ct => {
            const jid = ct.remoteJid || ct.id || '';
            const lid = ct.lid || '';
            const name = (ct.name || ct.pushName || ct.verifiedName || '').trim();
            const realPhone = normalizePhone(ct.phoneNumber || ct.remoteJidAlt || '');
            if (jid && isValidPersonName(name)) nameByKey.set(jid, name);
            if (lid && isValidPersonName(name)) nameByKey.set(lid, name);
            if (jid && realPhone) phoneByJid.set(jid, realPhone);
        });
        contactMetas.forEach(meta => {
            if (meta.remoteJid && meta.realPhone) phoneByJid.set(meta.remoteJid, meta.realPhone);
            if (meta.remoteJid && isValidPersonName(meta.displayName)) nameByKey.set(meta.remoteJid, meta.displayName);
        });

        const existingCustPhones = new Set();
        (Array.isArray(custDoc?.data) ? custDoc.data : []).forEach(c => {
            const p = normalizePhone(c.phone);
            if (p.length >= 8) existingCustPhones.add(p.slice(-8));
        });
        const pendingPhones = new Set();
        pendingList.forEach(s => {
            const p = normalizePhone(s.phone);
            if (p.length >= 8) pendingPhones.add(p.slice(-8));
        });

        const directChats = chats
            .filter(c => {
                const jid = c.remoteJid || c.id || '';
                return (jid.endsWith('@s.whatsapp.net') || jid.endsWith('@lid')) && jid !== 'status@broadcast';
            })
            .sort((a, b) => {
                const ta = (Number(a.conversationTimestamp || 0) * (Number(a.conversationTimestamp || 0) < 1e12 ? 1000 : 1)) || new Date(a.updatedAt || 0).getTime() || 0;
                const tb = (Number(b.conversationTimestamp || 0) * (Number(b.conversationTimestamp || 0) < 1e12 ? 1000 : 1)) || new Date(b.updatedAt || 0).getTime() || 0;
                return tb - ta;
            })
            .slice(0, maxChats);

        const result = directChats.map(c => {
            const jid = c.remoteJid || c.id || '';
            const alt = c.lastMessage?.key?.remoteJidAlt || c.lastMessage?.key?.senderPn || '';
            const phone = normalizePhone(
                c.phoneNumber
                || c.remoteJidAlt
                || (alt && !alt.endsWith('@lid') ? alt : '')
                || phoneByJid.get(jid)
                || jid
            );
            const lastMsgPush = !c.lastMessage?.key?.fromMe ? c.lastMessage?.pushName : '';
            const rawName = [nameByKey.get(jid), c.name, c.pushName, lastMsgPush].find(isValidPersonName) || '';
            const ts = (Number(c.conversationTimestamp || 0) * (Number(c.conversationTimestamp || 0) < 1e12 ? 1000 : 1)) || new Date(c.updatedAt || 0).getTime() || 0;
            const suffix = phone.length >= 8 ? phone.slice(-8) : '';
            return {
                jid,
                name: String(rawName).trim(),
                phone,
                lastActivity: ts ? new Date(ts).toISOString() : '',
                alreadyCustomer: suffix ? existingCustPhones.has(suffix) : false,
                alreadyPending: suffix ? pendingPhones.has(suffix) : false
            };
        });

        res.json({ success: true, chats: result, viaInstance: instance.label || instance.instanceName });
    } catch (e) {
        console.error('WhatsApp recent-chats error:', e);
        res.status(e.statusCode || 500).json({ error: e.message || 'Erro ao buscar conversas recentes.' });
    }
});

// 6c. Import selected recent chats into pending suggestions
app.post('/api/whatsapp/recent-chats/import', requireAuth, async (req, res) => {
    try {
        const items = Array.isArray(req.body?.items) ? req.body.items : [];
        if (items.length === 0) {
            return res.status(400).json({ error: 'Selecione pelo menos um contato.' });
        }

        const todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
        let added = 0;

        for (const item of items) {
            const phone = normalizePhone(item?.phone);
            if (!phone) continue;
            const cleanName = isValidPersonName(item?.name) ? String(item.name).trim() : '';
            const rawService = String(item?.streamingService || '').trim();
            const catalogMatch = matchCatalogPlan(rawService);
            const days = catalogMatch ? catalogMatch.days : 30;
            const category = days === 365 ? 'Anual (365d)' : days === 180 ? 'Semestral (180d)' : days === 90 ? 'Trimestral (90d)' : 'Mensal (30d)';
            const streamingService = catalogMatch ? catalogMatch.name : (rawService || 'Netflix Premium 4K (Tela)');

            const phoneKey = phone.length >= 8 ? phone.slice(-8) : '';
            const exists = await WhatsappSuggestion.findOne({
                userId: req.userId,
                streamingService,
                status: 'pending',
                ...(phoneKey ? { phone: { $regex: new RegExp(`${escapeRegExp(phoneKey)}$`) } } : { phone })
            });
            if (exists) continue;

            await WhatsappSuggestion.create({
                id: crypto.randomUUID(),
                userId: req.userId,
                name: cleanName,
                phone,
                streamingService,
                category,
                planValue: catalogMatch ? catalogMatch.price : 0,
                purchaseDate: todayIso,
                dueDate: addDaysIso(todayIso, days),
                status: 'pending',
                createdAt: new Date().toISOString()
            });
            added++;
        }

        const pending = await WhatsappSuggestion.find({ userId: req.userId, status: 'pending' }).sort({ createdAt: -1 });
        res.json({ success: true, added, suggestions: pending });
    } catch (e) {
        console.error('WhatsApp recent-chats import error:', e);
        res.status(500).json({ error: 'Erro ao importar conversas selecionadas.' });
    }
});

// 7b. Approve all pending suggestions in batch
app.post('/api/whatsapp/suggestions/approve-all', requireAuth, async (req, res) => {
    try {
        const items = Array.isArray(req.body?.items) ? req.body.items : [];
        if (items.length === 0) {
            await WhatsappSuggestion.updateMany(
                { userId: req.userId, status: 'pending' },
                { $set: { status: 'approved' } }
            );
            return res.json({ success: true });
        }

        for (const item of items) {
            if (!item?.id) continue;
            await WhatsappSuggestion.updateOne(
                { id: item.id, userId: req.userId },
                {
                    $set: {
                        name: item.name,
                        phone: item.phone,
                        streamingService: item.streamingService,
                        category: item.category,
                        planValue: Number(item.planValue) || 0,
                        purchaseDate: item.purchaseDate || '',
                        dueDate: item.dueDate || '',
                        status: 'approved'
                    }
                }
            );
        }
        res.json({ success: true, approved: items.length });
    } catch (e) {
        console.error('WhatsApp approve-all error:', e);
        res.status(500).json({ error: 'Erro ao aprovar todas as sugestões.' });
    }
});

// 7c. Discard all pending suggestions for current user
app.delete('/api/whatsapp/suggestions', requireAuth, async (req, res) => {
    try {
        const result = await WhatsappSuggestion.deleteMany({ userId: req.userId, status: 'pending' });
        res.json({ success: true, deleted: result.deletedCount || 0 });
    } catch (e) {
        console.error('WhatsApp reject-all error:', e);
        res.status(500).json({ error: 'Erro ao descartar sugestões.' });
    }
});

// 7d. Match existing customers to registered accounts by scanning WhatsApp chat messages for account emails (paginated)
app.post('/api/whatsapp/match-accounts', requireAuth, async (req, res) => {
    try {
        const { instanceId, offset = 0, limit = 8 } = req.body || {};
        const startOffset = Math.max(0, parseInt(offset, 10) || 0);
        const batchSize = Math.min(20, Math.max(1, parseInt(limit, 10) || 8));

        const evoConfig = await getEvolutionConfigForUser(req.userId);
        let instance = null;
        if (instanceId) {
            instance = await WhatsappInstance.findOne({ id: instanceId, userId: req.userId });
            if (instance) await refreshInstanceState(instance, evoConfig);
        } else {
            const allInstances = await WhatsappInstance.find({ userId: req.userId });
            // Prefer 'main' (WhatsApp Principal) first, then any other instance
            allInstances.sort((a, b) => (a.role === 'main' ? -1 : 1) - (b.role === 'main' ? -1 : 1));
            for (const cand of allInstances) {
                await refreshInstanceState(cand, evoConfig);
                if (cand.status === 'connected') {
                    instance = cand;
                    break;
                }
            }
        }
        if (!instance || instance.status !== 'connected') {
            return res.status(400).json({ error: 'Conecte seu WhatsApp primeiro para buscar as contas nas conversas.' });
        }

        const [accDoc, custDoc, chatsRes, contactMetas] = await Promise.all([
            Accounts.findOne({ userId: req.userId }),
            Customers.findOne({ userId: req.userId }),
            evolutionRequest(`/chat/findChats/${instance.instanceName}`, { method: 'POST', config: evoConfig, body: {} }).catch(() => []),
            WhatsappContactMeta.find({ instanceName: instance.instanceName })
        ]);

        const accountsList = Array.isArray(accDoc?.data) ? accDoc.data : [];
        const customersList = Array.isArray(custDoc?.data) ? custDoc.data : [];

        if (customersList.length === 0) {
            return res.json({
                success: true,
                matchedCount: 0,
                createdAccountsCount: 0,
                customersChecked: 0,
                totalCustomers: 0,
                nextOffset: 0,
                hasMore: false,
                messagesScanned: 0,
                chatsWithZeroMessages: 0,
                apiErrors: 0,
                lastApiError: '',
                viaInstance: instance.label || instance.instanceName,
                customers: [],
                accounts: accountsList
            });
        }

        const normalizeLink = (val) => String(val || '')
            .trim()
            .toLowerCase()
            .replace(/^https?:\/\//, '')
            .replace(/^www\./, '')
            .replace(/\/+$/, '');

        const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
        const handleRegex = /(?:^|[\s:;(\["'.])(@[a-zA-Z0-9._-]{2,})/g;
        const cpfRegex = /(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)|(?<!\d)\d{11}(?!\d)/g;
        const linkRegex = /(?:https?:\/\/|www\.)[^\s<>"']+|(?<![a-zA-Z0-9@._-])[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\/[^\s<>"']*/gi;

        const accountByEmail = new Map();
        const accountByHandle = new Map();
        const accountByCpf = new Map();
        const accountByLink = new Map();
        const accountRawEntries = [];

        accountsList.forEach(acc => {
            const raw = String(acc.email || '').trim();
            if (!raw) return;
            const rawLower = raw.toLowerCase();
            accountRawEntries.push({ rawLower, acc });

            // Extract emails even if acc.email contains notes like "email@gmail.com (Tela 1)"
            const extractedEmails = rawLower.match(emailRegex) || [];
            extractedEmails.forEach(em => {
                if (!accountByEmail.has(em)) accountByEmail.set(em, acc);
            });

            if (extractedEmails.length === 0) {
                const strippedHandle = rawLower.replace(/^[.\s]+/, '');
                if (strippedHandle.startsWith('@') && strippedHandle.length >= 3) {
                    accountByHandle.set(strippedHandle, acc);
                }
            }

            const extractedCpfs = raw.match(cpfRegex) || [];
            extractedCpfs.forEach(cpf => {
                const digits = cpf.replace(/\D/g, '');
                if (digits.length === 11 && !accountByCpf.has(digits)) {
                    accountByCpf.set(digits, acc);
                }
            });

            const extractedLinks = raw.match(linkRegex) || [];
            extractedLinks.forEach(lnk => {
                const normLink = normalizeLink(lnk);
                if (normLink && !accountByLink.has(normLink)) {
                    accountByLink.set(normLink, acc);
                }
            });
        });

        const chats = Array.isArray(chatsRes) ? chatsRes : (chatsRes?.chats || []);
        const jidByPhone = new Map();
        const jidByPhoneSuffix = new Map();
        chats.forEach(c => {
            const jid = c.remoteJid || c.id || '';
            const lastMsgAlt = c.lastMessage?.key?.remoteJidAlt || c.lastMessage?.key?.senderPn || '';
            const p = normalizePhone(c.phoneNumber || c.remoteJidAlt || (lastMsgAlt && !lastMsgAlt.endsWith('@lid') ? lastMsgAlt : '') || jid);
            if (p.length >= 8 && (jid.endsWith('@s.whatsapp.net') || jid.endsWith('@lid'))) {
                jidByPhone.set(p, jid);
                jidByPhoneSuffix.set(p.slice(-8), jid);
            }
        });
        contactMetas.forEach(meta => {
            if (meta.remoteJid && meta.realPhone && meta.realPhone.length >= 8) {
                jidByPhone.set(meta.realPhone, meta.remoteJid);
                jidByPhoneSuffix.set(meta.realPhone.slice(-8), meta.remoteJid);
            }
        });

        const buildCandidateJids = (rawPhone) => {
            const candidates = [];
            const fullPhone = rawPhone.length <= 11 ? `55${rawPhone}` : rawPhone;

            const exactHit = jidByPhone.get(fullPhone) || jidByPhone.get(rawPhone);
            if (exactHit) candidates.push(exactHit);

            const suffixHit = jidByPhoneSuffix.get(rawPhone.slice(-8));
            if (suffixHit) candidates.push(suffixHit);

            if (rawPhone.length >= 14) {
                candidates.push(`${rawPhone}@lid`);
            } else {
                candidates.push(`${fullPhone}@s.whatsapp.net`);
                // Brazilian 9th-digit fallback (13 digits <-> 12 digits)
                if (fullPhone.startsWith('55') && fullPhone.length === 13 && fullPhone[4] === '9') {
                    candidates.push(`${fullPhone.slice(0, 4)}${fullPhone.slice(5)}@s.whatsapp.net`);
                } else if (fullPhone.startsWith('55') && fullPhone.length === 12) {
                    candidates.push(`${fullPhone.slice(0, 4)}9${fullPhone.slice(4)}@s.whatsapp.net`);
                }
            }
            return Array.from(new Set(candidates));
        };

        const extractMessageText = (m) => {
            const outer = m?.message || {};
            const msg = outer.ephemeralMessage?.message
                || outer.viewOnceMessage?.message
                || outer.viewOnceMessageV2?.message
                || outer.documentWithCaptionMessage?.message
                || outer.editedMessage?.message?.protocolMessage?.editedMessage
                || outer.protocolMessage?.editedMessage
                || outer;
            return msg.conversation
                || msg.extendedTextMessage?.text
                || msg.imageMessage?.caption
                || msg.videoMessage?.caption
                || msg.documentMessage?.caption
                || '';
        };

        const STREAMING_KEYWORDS = [
            { platform: 'Prime Video', keywords: ['prime video', 'amazon prime', 'prime'] },
            { platform: 'Netflix', keywords: ['netflix'] },
            { platform: 'Disney+', keywords: ['disney+', 'disney plus', 'disney'] },
            { platform: 'Max', keywords: ['hbo max', 'hbo', 'max'] },
            { platform: 'Paramount+', keywords: ['paramount+', 'paramount plus', 'paramount'] },
            { platform: 'Apple TV', keywords: ['apple tv+', 'apple tv', 'apple'] },
            { platform: 'Crunchyroll', keywords: ['crunchyroll', 'crunchrool', 'crunchy'] },
            { platform: 'Globoplay', keywords: ['globoplay'] },
            { platform: 'Claro TV', keywords: ['claro tv', 'claro'] },
            { platform: 'Vivo Play', keywords: ['vivo play', 'vivo'] },
            { platform: 'Sky+', keywords: ['sky+', 'sky'] },
            { platform: 'Premiere', keywords: ['premiere'] },
            { platform: 'Telecine', keywords: ['telecine'] },
            { platform: 'Combate', keywords: ['combate'] },
            { platform: 'Spotify', keywords: ['spotify'] },
            { platform: 'Youtube', keywords: ['youtube premium', 'youtube'] },
            { platform: 'Deezer', keywords: ['deezer'] },
            { platform: 'Canva', keywords: ['canva'] },
            { platform: 'ChatGPT', keywords: ['chatgpt'] },
            { platform: 'CapCut', keywords: ['capcut'] },
            { platform: 'Duolingo', keywords: ['duolingo'] },
            { platform: 'IPTV', keywords: ['iptv'] },
            { platform: 'UniTV', keywords: ['unitv'] },
            { platform: 'Viki', keywords: ['viki', 'rakuten'] },
            { platform: 'Looke', keywords: ['looke'] },
            { platform: 'Mubi', keywords: ['mubi'] },
            { platform: 'YouCine', keywords: ['youcine'] },
            { platform: 'Kocowa', keywords: ['kocowa'] },
            { platform: 'Zapping', keywords: ['zapping'] }
        ];

        const detectStreamingAndType = (text) => {
            const norm = normalizeMatchText(text);
            if (!norm) return { accessType: '', platform: '', score: 0 };

            let accessType = '';
            if (/\btelas?\b/.test(norm)) accessType = 'Tela';
            else if (/\bcontas?\b/.test(norm)) accessType = 'Conta';

            let platform = '';
            for (const entry of STREAMING_KEYWORDS) {
                for (const kw of entry.keywords) {
                    const escaped = escapeRegExp(normalizeMatchText(kw));
                    if (new RegExp(`(?:^|\\b)${escaped}(?:\\b|$)`).test(norm)) {
                        platform = entry.platform;
                        break;
                    }
                }
                if (platform) break;
            }

            const score = (accessType ? 2 : 0) + (platform ? 2 : 0);
            return { accessType, platform, score };
        };

        const targetCustomers = customersList.filter(c => normalizePhone(c.phone).length >= 8);
        const batchCustomers = targetCustomers.slice(startOffset, startOffset + batchSize);
        const nextOffset = startOffset + batchCustomers.length;
        const hasMore = nextOffset < targetCustomers.length;

        let matchedCount = 0;
        let createdAccountsCount = 0;
        let messagesScanned = 0;
        let chatsWithZeroMessages = 0;
        const zeroMessageCustomers = [];
        let apiErrors = 0;
        let lastApiError = '';

        const updatesByCustomerId = new Map();
        const newlyCreatedAccounts = [];
        const todayIso = new Date().toISOString().slice(0, 10);
        const defaultExpiryIso = addDaysIso(todayIso, 30);

        const inferPlatformFromCustomer = (cust) => {
            const subs = Array.isArray(cust?.subscriptions) ? cust.subscriptions : [];
            const unlinkedSub = subs.find(s => !s.accountId && s.streamingService) || subs[0];
            const rawSvc = String(unlinkedSub?.streamingService || cust?.streamingService || '').trim();
            const lower = rawSvc.toLowerCase();
            let platform = 'Outra';
            if (lower.includes('netflix')) platform = 'Netflix';
            else if (lower.includes('prime')) platform = 'Prime Video';
            else if (lower.includes('disney')) platform = 'Disney+';
            else if (lower.includes('hbo') || lower.includes('max')) platform = 'Max';
            else if (lower.includes('paramount')) platform = 'Paramount+';
            else if (lower.includes('spotify')) platform = 'Spotify';
            else if (lower.includes('youtube')) platform = 'Youtube';
            else if (lower.includes('claro')) platform = 'Claro TV';
            else if (lower.includes('vivo')) platform = 'Vivo Play';
            else if (lower.includes('globoplay')) platform = 'Globoplay';
            else if (lower.includes('sky')) platform = 'Sky+';
            else if (lower.includes('iptv')) platform = 'IPTV';
            else if (rawSvc) platform = rawSvc;

            return {
                platform,
                plan: String(unlinkedSub?.category || cust?.category || 'Mensal').trim() || 'Mensal',
                activationDate: unlinkedSub?.purchaseDate || cust?.purchaseDate || todayIso,
                expiryDate: unlinkedSub?.dueDate || cust?.dueDate || defaultExpiryIso
            };
        };

        // Scan current batch in parallel chunks of 4 to avoid overloading Evolution API
        for (let i = 0; i < batchCustomers.length; i += 4) {
            const chunk = batchCustomers.slice(i, i + 4);
            await Promise.all(chunk.map(async (cust) => {
                const rawPhone = normalizePhone(cust.phone);
                const candidateJids = buildCandidateJids(rawPhone);

                let rawMsgs = [];
                for (const jid of candidateJids) {
                    const jidMsgs = [];
                    const maxPages = 4;
                    for (let page = 1; page <= maxPages; page++) {
                        try {
                            const msgsRes = await evolutionRequest(`/chat/findMessages/${instance.instanceName}`, {
                                method: 'POST',
                                config: evoConfig,
                                body: { where: { key: { remoteJid: jid } }, page, offset: 50, limit: 50 }
                            });
                            const pageRecs = Array.isArray(msgsRes) ? msgsRes : (msgsRes?.messages?.records || msgsRes?.records || []);
                            if (pageRecs.length === 0) break;
                            jidMsgs.push(...pageRecs);
                            const totalPages = Number(msgsRes?.messages?.pages || 1);
                            if (page >= totalPages || pageRecs.length < 50) break;
                        } catch (err) {
                            apiErrors++;
                            lastApiError = err.message || 'Erro ao consultar mensagens na Evolution API';
                            break;
                        }
                    }
                    if (jidMsgs.length > 0) {
                        rawMsgs = jidMsgs;
                        break;
                    }
                }

                if (rawMsgs.length === 0) {
                    chatsWithZeroMessages++;
                    if (zeroMessageCustomers.length < 10) {
                        zeroMessageCustomers.push(cust.name || cust.phone || 'Sem nome');
                    }
                    return;
                }

                messagesScanned += rawMsgs.length;
                const sortedMsgs = [...rawMsgs].sort((a, b) => Number(a?.messageTimestamp || 0) - Number(b?.messageTimestamp || 0));
                const candidateHits = [];

                const recordCandidate = (accOrEmail, isNewEmail, ctx) => {
                    candidateHits.push({ accOrEmail, isNewEmail, score: ctx.score, contextPlatform: ctx.platform, contextType: ctx.accessType });
                };

                sortedMsgs.forEach((m, idx) => {
                    const text = extractMessageText(m);
                    if (!text) return;

                    const ctxCurrent = detectStreamingAndType(text);
                    const prevText = idx > 0 ? extractMessageText(sortedMsgs[idx - 1]) : '';
                    const ctxPrev = prevText ? detectStreamingAndType(prevText) : { accessType: '', platform: '', score: 0 };
                    const ctx = {
                        accessType: ctxCurrent.accessType || ctxPrev.accessType || '',
                        platform: ctxCurrent.platform || ctxPrev.platform || '',
                        score: Math.max(ctxCurrent.score, ctxPrev.score, (ctxCurrent.accessType || ctxPrev.accessType ? 2 : 0) + (ctxCurrent.platform || ctxPrev.platform ? 2 : 0))
                    };

                    // 1. E-mail (vincula conta existente ou cria automaticamente em Contas e Telas)
                    const emails = text.match(emailRegex) || [];
                    emails.forEach(em => {
                        const emLower = em.toLowerCase();
                        const existing = accountByEmail.get(emLower);
                        recordCandidate(existing || emLower, !existing, ctx);
                    });

                    // 2. Arroba (@handle)
                    let handleMatch;
                    handleRegex.lastIndex = 0;
                    while ((handleMatch = handleRegex.exec(text)) !== null) {
                        const hit = accountByHandle.get(handleMatch[1].toLowerCase());
                        if (hit) recordCandidate(hit, false, ctx);
                    }

                    // 3. CPF
                    const cpfs = text.match(cpfRegex) || [];
                    cpfs.forEach(cpf => {
                        const hit = accountByCpf.get(cpf.replace(/\D/g, ''));
                        if (hit) recordCandidate(hit, false, ctx);
                    });

                    // 4. Link / URL
                    const links = text.match(linkRegex) || [];
                    links.forEach(lnk => {
                        const hit = accountByLink.get(normalizeLink(lnk));
                        if (hit) recordCandidate(hit, false, ctx);
                    });

                    // 5. Fallback para outros identificadores exatos no texto
                    const textLower = text.toLowerCase();
                    accountRawEntries.forEach(({ rawLower, acc }) => {
                        if (rawLower.length >= 5 && textLower.includes(rawLower)) {
                            recordCandidate(acc, false, ctx);
                        }
                    });
                });

                // Prioriza mensagens com "tela"/"conta" e nome do streaming antes do fallback
                candidateHits.sort((a, b) => b.score - a.score);

                const foundAccounts = [];
                const seenAccIds = new Set();
                const addMatchedAccount = (acc) => {
                    if (acc && !seenAccIds.has(String(acc.id))) {
                        seenAccIds.add(String(acc.id));
                        foundAccounts.push(acc);
                    }
                };

                candidateHits.forEach(item => {
                    if (!item.isNewEmail) {
                        addMatchedAccount(item.accOrEmail);
                        return;
                    }
                    const emLower = item.accOrEmail;
                    let hit = accountByEmail.get(emLower);
                    if (!hit) {
                        const inferred = inferPlatformFromCustomer(cust);
                        const resolvedPlatform = item.contextPlatform || inferred.platform;
                        const resolvedPlan = item.contextType
                            ? `${item.contextType} • ${inferred.plan}`
                            : inferred.plan;
                        hit = {
                            id: Date.now() + newlyCreatedAccounts.length + Math.floor(Math.random() * 1000),
                            platform: resolvedPlatform,
                            email: emLower,
                            password: '',
                            plan: resolvedPlan,
                            activationDate: inferred.activationDate,
                            expiryDate: inferred.expiryDate,
                            status: 'active'
                        };
                        accountByEmail.set(emLower, hit);
                        newlyCreatedAccounts.push(hit);
                        createdAccountsCount++;
                    }
                    addMatchedAccount(hit);
                });

                if (foundAccounts.length > 0) {
                    updatesByCustomerId.set(String(cust.id), foundAccounts);
                }
            }));
        }

        let latestAccounts = accountsList;
        if (newlyCreatedAccounts.length > 0) {
            const freshAccDoc = await Accounts.findOne({ userId: req.userId });
            latestAccounts = Array.isArray(freshAccDoc?.data) ? freshAccDoc.data : accountsList;
            const existingEmails = new Set(
                latestAccounts.map(a => String(a.email || '').trim().toLowerCase()).filter(Boolean)
            );
            newlyCreatedAccounts.forEach(newAcc => {
                if (!existingEmails.has(newAcc.email)) {
                    existingEmails.add(newAcc.email);
                    latestAccounts.push(newAcc);
                }
            });
            await Accounts.findOneAndUpdate(
                { userId: req.userId },
                { data: latestAccounts },
                { upsert: true }
            );
        }

        let latestCustomers = customersList;
        if (updatesByCustomerId.size > 0) {
            // Re-fetch latest Customers doc right before writing to reduce race conditions
            const freshCustDoc = await Customers.findOne({ userId: req.userId });
            latestCustomers = Array.isArray(freshCustDoc?.data) ? freshCustDoc.data : customersList;

            latestCustomers.forEach(cust => {
                const foundAccounts = updatesByCustomerId.get(String(cust.id));
                if (!foundAccounts || foundAccounts.length === 0) return;

                if (!Array.isArray(cust.subscriptions) || cust.subscriptions.length === 0) {
                    cust.subscriptions = [{
                        id: `${cust.id}_default`,
                        accountId: cust.accountId || '',
                        streamingService: cust.streamingService || '',
                        category: cust.category || '',
                        planValue: cust.planValue || 0,
                        purchaseDate: cust.purchaseDate || cust.startDate || '',
                        dueDate: cust.dueDate || ''
                    }];
                }

                foundAccounts.forEach(acc => {
                    const alreadyLinked = cust.subscriptions.some(s => String(s.accountId) === String(acc.id));
                    if (alreadyLinked) return;

                    const accPlat = String(acc.platform || '').toLowerCase();
                    const matchingUnlinked = cust.subscriptions.find(s =>
                        !s.accountId && s.streamingService && (
                            s.streamingService.toLowerCase().includes(accPlat)
                            || accPlat.includes(s.streamingService.toLowerCase())
                        )
                    ) || cust.subscriptions.find(s => !s.accountId);

                    if (matchingUnlinked) {
                        matchingUnlinked.accountId = acc.id;
                        if (!matchingUnlinked.streamingService) matchingUnlinked.streamingService = acc.platform;
                    } else {
                        cust.subscriptions.push({
                            id: `sub_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
                            accountId: acc.id,
                            streamingService: acc.platform,
                            category: acc.plan || 'Mensal (30d)',
                            planValue: 0,
                            purchaseDate: new Date().toISOString().slice(0, 10),
                            dueDate: acc.expiryDate || ''
                        });
                    }
                    matchedCount++;
                });

                const firstSub = cust.subscriptions[0];
                if (firstSub && firstSub.accountId) {
                    cust.accountId = firstSub.accountId;
                    if (!cust.streamingService) cust.streamingService = firstSub.streamingService;
                }
            });

            if (matchedCount > 0) {
                await Customers.findOneAndUpdate(
                    { userId: req.userId },
                    { data: latestCustomers },
                    { upsert: true }
                );
            }
        }

        res.json({
            success: true,
            matchedCount,
            createdAccountsCount,
            customersChecked: batchCustomers.length,
            totalCustomers: targetCustomers.length,
            nextOffset,
            hasMore,
            messagesScanned,
            chatsWithZeroMessages,
            zeroMessageCustomers,
            apiErrors,
            lastApiError,
            viaInstance: instance.label || instance.instanceName,
            customers: matchedCount > 0 || !hasMore ? latestCustomers : undefined,
            accounts: createdAccountsCount > 0 || !hasMore ? latestAccounts : undefined
        });
    } catch (e) {
        console.error('WhatsApp match-accounts error:', e);
        res.status(e.statusCode || 500).json({ error: e.message || 'Erro ao vincular contas pelas conversas.' });
    }
});

// 8. Send a single renewal message manually via button click (with per-instance daily limit)
app.post('/api/whatsapp/send-renewal', requireAuth, async (req, res) => {
    const { phone, message, instanceId } = req.body || {};
    const cleanPhone = String(phone || '').replace(/\D/g, '');
    if (!cleanPhone || !message || !String(message).trim()) {
        return res.status(400).json({ error: 'Telefone e mensagem são obrigatórios.' });
    }

    const formattedNumber = cleanPhone.length <= 11 ? `55${cleanPhone}` : cleanPhone;

    try {
        const today = new Date().toISOString().slice(0, 10);
        const dailyLimit = Number(process.env.WHATSAPP_DAILY_LIMIT || 50);
        let instance = null;

        if (instanceId && instanceId !== 'auto') {
            instance = await WhatsappInstance.findOne({ id: instanceId, userId: req.userId, status: 'connected' });
            if (!instance) {
                return res.status(400).json({ error: 'Nenhum WhatsApp conectado disponível para envio.' });
            }
            if (instance.dailySentDate !== today) {
                instance.dailySentDate = today;
                instance.dailySentCount = 0;
            }
            if (instance.dailySentCount >= dailyLimit) {
                return res.status(429).json({
                    error: `Limite diário (${dailyLimit} msgs) atingido para "${instance.label}". Selecione outro WhatsApp conectado ou use o modo Automático (Intercalado).`
                });
            }
        } else {
            const connectedInstances = await WhatsappInstance.find({ userId: req.userId, status: 'connected' });
            if (!connectedInstances.length) {
                return res.status(400).json({ error: 'Nenhum WhatsApp conectado disponível para envio.' });
            }

            for (const inst of connectedInstances) {
                if (inst.dailySentDate !== today) {
                    inst.dailySentDate = today;
                    inst.dailySentCount = 0;
                }
            }

            const available = connectedInstances.filter(inst => inst.dailySentCount < dailyLimit);
            if (!available.length) {
                return res.status(429).json({
                    error: `Todos os WhatsApps conectados atingiram o limite diário (${dailyLimit} msgs). Conecte outro número ou aguarde amanhã.`
                });
            }

            // Intercalado (round-robin): menor uso hoje primeiro; desempate pelo menos usado recentemente e Auxiliares antes do Principal
            available.sort((a, b) => {
                if (a.dailySentCount !== b.dailySentCount) {
                    return a.dailySentCount - b.dailySentCount;
                }
                const aTime = a.updatedAt || '';
                const bTime = b.updatedAt || '';
                if (aTime !== bTime) {
                    return aTime.localeCompare(bTime);
                }
                if (a.role !== b.role) {
                    return a.role === 'sender' ? -1 : 1;
                }
                return 0;
            });

            instance = available[0];
        }

        const evoConfig = await getEvolutionConfigForUser(req.userId);
        await evolutionRequest(`/message/sendText/${instance.instanceName}`, {
            method: 'POST',
            config: evoConfig,
            body: {
                number: formattedNumber,
                text: String(message).trim()
            }
        });

        instance.dailySentCount += 1;
        instance.updatedAt = new Date().toISOString();
        await instance.save();

        res.json({
            success: true,
            sentVia: instance.label,
            dailySentCount: instance.dailySentCount,
            dailyLimit
        });
    } catch (e) {
        console.error('WhatsApp send-renewal error:', e);
        res.status(e.statusCode || 500).json({ error: e.message || 'Erro ao enviar mensagem pelo WhatsApp.' });
    }
});

// 7. Approve or reject (delete) a WhatsApp suggestion
app.patch('/api/whatsapp/suggestions/:id', requireAuth, async (req, res) => {
    try {
        const suggestion = await WhatsappSuggestion.findOne({ id: req.params.id, userId: req.userId });
        if (!suggestion) {
            return res.status(404).json({ error: 'Sugestão não encontrada.' });
        }

        if (req.body.status === 'rejected') {
            await WhatsappSuggestion.deleteOne({ id: req.params.id, userId: req.userId });
            return res.json({ success: true, deleted: true });
        }

        const allowedFields = ['name', 'phone', 'streamingService', 'category', 'planValue', 'purchaseDate', 'dueDate', 'status'];
        for (const field of allowedFields) {
            if (req.body[field] !== undefined) {
                suggestion[field] = req.body[field];
            }
        }
        await suggestion.save();
        res.json({ success: true, suggestion });
    } catch (e) {
        console.error('WhatsApp suggestion update error:', e);
        res.status(500).json({ error: 'Erro ao atualizar sugestão.' });
    }
});

// 9. User Settings (Default Pix Key & Per-User Evolution API IP/URL)
app.get('/api/settings', requireAuth, async (req, res) => {
    try {
        const doc = await UserSettings.findOne({ userId: req.userId });
        res.json({
            pixKey: doc ? (doc.pixKey || '') : '',
            evolutionApiUrl: doc ? (doc.evolutionApiUrl || '') : '',
            hasEvolutionApiKey: Boolean(doc && doc.evolutionApiKey)
        });
    } catch (e) {
        res.status(500).json({ error: 'Erro ao carregar configurações.' });
    }
});

app.post('/api/settings', requireAuth, async (req, res) => {
    try {
        const updateFields = { updatedAt: new Date().toISOString() };
        if (req.body?.pixKey !== undefined) {
            updateFields.pixKey = String(req.body.pixKey || '').trim();
        }
        if (req.body?.evolutionApiUrl !== undefined) {
            updateFields.evolutionApiUrl = String(req.body.evolutionApiUrl || '').trim().replace(/\/+$/, '');
        }
        if (req.body?.evolutionApiKey !== undefined) {
            updateFields.evolutionApiKey = String(req.body.evolutionApiKey || '').trim();
        }

        const doc = await UserSettings.findOneAndUpdate(
            { userId: req.userId },
            { $set: updateFields },
            { upsert: true, new: true }
        );
        res.json({
            success: true,
            pixKey: doc.pixKey || '',
            evolutionApiUrl: doc.evolutionApiUrl || '',
            hasEvolutionApiKey: Boolean(doc.evolutionApiKey)
        });
    } catch (e) {
        res.status(500).json({ error: 'Erro ao salvar configurações.' });
    }
});

// Serve Stream-Manager as the root page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'streaming', 'index.html'));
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
