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
    return { baseUrl, apiKey, isConfigured: Boolean(baseUrl && apiKey) };
}

async function evolutionRequest(path, { method = 'GET', body } = {}) {
    const { baseUrl, apiKey, isConfigured } = getEvolutionConfig();
    if (!isConfigured) {
        const err = new Error('Integração WhatsApp não configurada (EVOLUTION_API_URL / EVOLUTION_API_KEY ausentes).');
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

/**
 * Extracts structured streaming contract data from a WhatsApp conversation using Gemini.
 */
async function extractSubscriptionsWithGemini(contactName, phone, messagesText, labels = []) {
    const geminiKey = process.env.GEMINI_API_KEY;
    if (!geminiKey) {
        const err = new Error('GEMINI_API_KEY não configurada para extração automática.');
        err.statusCode = 503;
        throw err;
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const labelsLine = labels.length > 0 ? `Etiquetas do WhatsApp Business: ${labels.join(', ')}` : '';
    const prompt = [
        'Você é um assistente que extrai contratos de venda de contas de streaming a partir de conversas e etiquetas do WhatsApp.',
        `Data de referência (hoje): ${todayIso}.`,
        `Contato: ${contactName || 'Desconhecido'} | Telefone: ${phone}`,
        labelsLine,
        'Analise as etiquetas e mensagens abaixo e retorne APENAS um JSON válido no formato:',
        '{',
        '  "name": "Nome do cliente",',
        '  "phone": "somente dígitos",',
        '  "subscriptions": [',
        '    {',
        '      "streamingService": "Nome do streaming (ex: Netflix, Disney+, Max, Prime Video, IPTV)",',
        '      "category": "Categoria/Periodicidade (ex: Mensal / Tela, Anual / Família)",',
        '      "planValue": 25.00,',
        '      "purchaseDate": "YYYY-MM-DD",',
        '      "dueDate": "YYYY-MM-DD"',
        '    }',
        '  ]',
        '}',
        'Regras:',
        '- PRIORIDADE MÁXIMA DAS ETIQUETAS: Quando houver "Etiquetas do WhatsApp Business" indicando o streaming, plano ou categoria, elas têm PRIORIDADE sobre o texto da conversa para definir "streamingService" e "category". Use o texto da conversa para complementar valor, datas ou informações que não estejam na etiqueta.',
        '- NOME DO CLIENTE: Extraia o NOME REAL da pessoa (ex: citado em "Olá João", "aqui é a Maria", comprovante Pix, ou no campo Contato acima). NUNCA preencha "name" com palavras genéricas como "Cliente", "Desconhecido", "Não informado" ou "Usuário". Se não encontrar nenhum nome real, retorne "" (vazio).',
        '- Cada conta de streaming que o cliente assina deve ser um item separado em "subscriptions", com sua própria data de compra (purchaseDate) e vencimento do contrato com o cliente (dueDate).',
        '- Se não houver nenhum indício de assinatura/compra de streaming nem nas etiquetas nem nas mensagens, retorne "subscriptions": [].',
        '- Se a data de vencimento não estiver explícita mas houver indicação do prazo (ex: mensal = +30 dias, anual = +365 dias), calcule a partir de purchaseDate (ou use hoje como purchaseDate se a compra for confirmada sem data).',
        '',
        'Mensagens:',
        messagesText || '(Sem mensagens de texto recentes; considere apenas as etiquetas se indicarem assinatura)'
    ].filter(Boolean).join('\n');

    const candidateModels = ['gemini-3.5-flash-lite', 'gemini-3.5-flash'];
    let lastErrorText = '';
    let lastStatus = 500;

    for (let attempt = 0; attempt < 2; attempt++) {
        for (const model of candidateModels) {
            const res = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contents: [{ parts: [{ text: prompt }] }],
                        generationConfig: { responseMimeType: 'application/json' }
                    })
                }
            );

            if (res.ok) {
                const payload = await res.json();
                const rawJson = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
                return JSON.parse(rawJson);
            }

            lastStatus = res.status;
            lastErrorText = await res.text();
            if (![404, 429, 503].includes(res.status)) {
                break;
            }
        }
        if ([429, 503].includes(lastStatus) && attempt === 0) {
            await new Promise(r => setTimeout(r, 1200));
        } else {
            break;
        }
    }

    if ([429, 503].includes(lastStatus)) {
        const err = new Error('Limite temporário de requisições do Gemini atingido. Aguarde ~30 segundos e tente novamente.');
        err.statusCode = 429;
        throw err;
    }

    throw new Error(`Gemini API HTTP ${lastStatus}: ${lastErrorText}`);
}

async function refreshInstanceState(instance) {
    if (!getEvolutionConfig().isConfigured || !instance?.instanceName) return instance;
    try {
        const stateRes = await evolutionRequest(`/instance/connectionState/${instance.instanceName}`);
        const state = stateRes?.instance?.state || stateRes?.state;
        const mapped = state === 'open' ? 'connected' : (state === 'connecting' ? 'connecting' : 'disconnected');
        if (mapped !== instance.status) {
            instance.status = mapped;
            if (mapped === 'connected') instance.qrCode = '';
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
        const { isConfigured } = getEvolutionConfig();
        const instances = await WhatsappInstance.find({ userId: req.userId }).sort({ createdAt: 1, updatedAt: -1 });
        for (const inst of instances) {
            if (!inst.id) {
                inst.id = crypto.randomUUID();
                await inst.save();
            }
            await refreshInstanceState(inst);
        }

        const primary = instances.find(i => i.status === 'connected') || instances[0];
        res.json({
            configured: isConfigured,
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

        try {
            const created = await evolutionRequest('/instance/create', {
                method: 'POST',
                body: {
                    instanceName,
                    qrcode: true,
                    integration: 'WHATSAPP-BAILEYS',
                    syncFullHistory: true
                }
            });
            qrCode = created?.qrcode?.base64 || created?.base64 || '';
        } catch (createErr) {
            const connected = await evolutionRequest(`/instance/connect/${instanceName}`);
            qrCode = connected?.base64 || connected?.qrcode?.base64 || '';
            if (connected?.instance?.state === 'open') {
                status = 'connected';
            }
        }

        await evolutionRequest(`/settings/set/${instanceName}`, {
            method: 'POST',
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
            await evolutionRequest(`/webhook/set/${instanceName}`, {
                method: 'POST',
                body: {
                    enabled: true,
                    url: fullWebhookUrl,
                    webhookByEvents: false,
                    events: ['CONNECTION_UPDATE', 'MESSAGES_UPSERT']
                }
            }).catch(err => console.warn('Webhook set warning:', err.message));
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
        const query = instanceId ? { id: instanceId, userId: req.userId } : { userId: req.userId };
        const instance = await WhatsappInstance.findOne(query);
        if (!instance) {
            return res.json({ success: true, status: 'disconnected' });
        }

        if (getEvolutionConfig().isConfigured) {
            await evolutionRequest(`/instance/logout/${instance.instanceName}`, { method: 'DELETE' }).catch(() => {});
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
        const instance = await WhatsappInstance.findOne({ id: req.params.id, userId: req.userId });
        if (!instance) {
            return res.status(404).json({ error: 'Instância não encontrada.' });
        }
        if (getEvolutionConfig().isConfigured) {
            await evolutionRequest(`/instance/logout/${instance.instanceName}`, { method: 'DELETE' }).catch(() => {});
            await evolutionRequest(`/instance/delete/${instance.instanceName}`, { method: 'DELETE' }).catch(() => {});
        }
        await WhatsappInstance.deleteOne({ id: instance.id, userId: req.userId });
        res.json({ success: true });
    } catch (e) {
        console.error('WhatsApp delete instance error:', e);
        res.status(500).json({ error: 'Erro ao remover instância.' });
    }
});

// 4. Evolution API Webhook receiver
app.post('/api/whatsapp/webhook', async (req, res) => {
    const expectedSecret = process.env.EVOLUTION_WEBHOOK_SECRET;
    if (expectedSecret && req.query.secret !== expectedSecret && req.headers['x-webhook-secret'] !== expectedSecret) {
        return res.status(403).json({ error: 'Invalid webhook secret.' });
    }

    const event = (req.body?.event || '').toLowerCase();
    const instanceName = req.body?.instance || '';
    const data = req.body?.data || {};

    try {
        if (event.includes('connection') && instanceName) {
            const state = data.state || data?.instance?.state;
            const status = state === 'open' ? 'connected' : (state === 'connecting' ? 'connecting' : 'disconnected');
            await WhatsappInstance.findOneAndUpdate(
                { instanceName },
                {
                    status,
                    qrCode: status === 'connected' ? '' : undefined,
                    updatedAt: new Date().toISOString()
                }
            );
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
        const { instanceId, labelFilter, savedOnly, offset = 0 } = req.body || {};
        const cleanLabelFilter = String(labelFilter || '').trim().toLowerCase();
        const startOffset = Math.max(0, parseInt(offset, 10) || 0);
        const batchSize = 15;

        const instance = instanceId
            ? await WhatsappInstance.findOne({ id: instanceId, userId: req.userId })
            : (await WhatsappInstance.findOne({ userId: req.userId, status: 'connected', role: 'main' })
                || await WhatsappInstance.findOne({ userId: req.userId, status: 'connected' }));

        if (!instance || instance.status !== 'connected') {
            return res.status(400).json({ error: 'Conecte um WhatsApp primeiro antes de sincronizar.' });
        }

        const chatsRes = await evolutionRequest(`/chat/findChats/${instance.instanceName}`, {
            method: 'POST',
            body: {}
        });
        const chats = Array.isArray(chatsRes) ? chatsRes : (chatsRes?.chats || []);
        const labelsRes = await evolutionRequest(`/label/findLabels/${instance.instanceName}`).catch(() => []);
        const rawLabels = Array.isArray(labelsRes) ? labelsRes : (labelsRes?.labels || []);
        const labelNameById = new Map();
        rawLabels.forEach(lb => {
            if (lb?.id && lb?.name) {
                labelNameById.set(String(lb.id), String(lb.name));
            }
        });

        const contactsRes = await evolutionRequest(`/chat/findContacts/${instance.instanceName}`, {
            method: 'POST',
            body: {}
        }).catch(() => []);
        const contactsList = Array.isArray(contactsRes) ? contactsRes : (contactsRes?.contacts || []);
        const contactNameByJid = new Map();
        const savedNameByJid = new Map();
        const knownContactJids = new Set();
        const phoneByJid = new Map();
        contactsList.forEach(ct => {
            const cJid = ct.remoteJid || ct.id || '';
            const savedName = (ct.name || '').trim();
            const cName = savedName || ct.pushName || ct.verifiedName || '';
            const cRealPhone = normalizePhone(ct.phoneNumber || ct.remoteJidAlt || '');
            if (cJid) {
                knownContactJids.add(cJid);
                const cPhone = normalizePhone(cJid);
                if (cPhone) knownContactJids.add(cPhone);
            }
            if (cJid && savedName) {
                savedNameByJid.set(cJid, savedName);
                const cPhone = normalizePhone(cJid);
                if (cPhone) savedNameByJid.set(cPhone, savedName);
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

        const resolveChatLabels = (chat) => {
            const raw = Array.isArray(chat.labels) ? chat.labels : (Array.isArray(chat.labelIds) ? chat.labelIds : []);
            return raw.map(item => {
                if (typeof item === 'object' && item !== null) {
                    return String(item.name || labelNameById.get(String(item.id)) || '').trim();
                }
                return String(labelNameById.get(String(item)) || item).trim();
            }).filter(Boolean);
        };

        // Only scan real WhatsApp chats (plus contacts that have WhatsApp Business labels),
        // so we don't scan 1000+ old phonebook entries that have no conversation.
        const seenJids = new Set();
        const combinedChats = [];
        const sortedChats = [...chats].sort((a, b) => {
            const ta = Number(a.conversationTimestamp || 0) || new Date(a.updatedAt || 0).getTime() || 0;
            const tb = Number(b.conversationTimestamp || 0) || new Date(b.updatedAt || 0).getTime() || 0;
            return tb - ta;
        });

        sortedChats.forEach(c => {
            const jid = c.remoteJid || c.id || '';
            if ((jid.endsWith('@s.whatsapp.net') || jid.endsWith('@lid')) && jid !== 'status@broadcast') {
                seenJids.add(jid);
                combinedChats.push(c);
            }
        });
        contactsList.forEach(ct => {
            const jid = ct.remoteJid || ct.id || '';
            const hasLabels = Array.isArray(ct.labels) && ct.labels.length > 0;
            if ((jid.endsWith('@s.whatsapp.net') || jid.endsWith('@lid')) && jid !== 'status@broadcast' && !seenJids.has(jid) && hasLabels) {
                seenJids.add(jid);
                combinedChats.push({
                    remoteJid: jid,
                    pushName: ct.pushName || ct.name || ct.verifiedName || '',
                    name: ct.name || ct.pushName || ct.verifiedName || '',
                    phoneNumber: ct.phoneNumber || '',
                    remoteJidAlt: ct.remoteJidAlt || '',
                    labels: ct.labels || []
                });
            }
        });

        const filteredChats = combinedChats.filter(c => {
            const jid = c.remoteJid || c.id || '';
            const phone = normalizePhone(c.phoneNumber || c.remoteJidAlt || phoneByJid.get(jid) || jid);
            const isSavedContact = Boolean(
                (c.name && !/^\d+$/.test(String(c.name).trim()))
                || savedNameByJid.get(jid)
                || savedNameByJid.get(phone)
                || knownContactJids.has(jid)
                || (phone && knownContactJids.has(phone))
            );
            if (savedOnly && !isSavedContact) {
                return false;
            }
            if (cleanLabelFilter) {
                const labels = resolveChatLabels(c).map(l => l.toLowerCase());
                return labels.some(l => l.includes(cleanLabelFilter));
            }
            return true;
        });

        const scanLimit = 35;
        const directChats = filteredChats.slice(startOffset, startOffset + scanLimit);
        const nextOffset = startOffset + directChats.length;
        const hasMore = nextOffset < filteredChats.length;

        let createdCount = 0;
        let chatsWithMessages = 0;
        const geminiQueue = [];

        // Fetch messages in parallel chunks of 5 so we can scan 35 contacts quickly
        for (let i = 0; i < directChats.length; i += 5) {
            const chunk = directChats.slice(i, i + 5);
            const results = await Promise.all(chunk.map(async (chat) => {
                const jid = chat.remoteJid || chat.id;
                const phone = normalizePhone(chat.phoneNumber || chat.remoteJidAlt || phoneByJid.get(jid) || jid);
                const rawContactName = savedNameByJid.get(jid)
                    || savedNameByJid.get(phone)
                    || chat.name
                    || chat.pushName
                    || contactNameByJid.get(jid)
                    || contactNameByJid.get(phone)
                    || '';
                const contactName = /^\d+$/.test(rawContactName.trim()) ? '' : rawContactName.trim();
                const chatLabels = resolveChatLabels(chat);

                const msgsRes = await evolutionRequest(`/chat/findMessages/${instance.instanceName}`, {
                    method: 'POST',
                    body: { where: { key: { remoteJid: jid } }, limit: 25 }
                }).catch(() => []);

                const rawMsgs = Array.isArray(msgsRes) ? msgsRes : (msgsRes?.messages?.records || msgsRes?.records || []);
                let msgRealPhone = '';
                let msgPushName = '';
                const messagesText = rawMsgs
                    .map(m => {
                        if (!msgRealPhone) {
                            const alt = m?.key?.remoteJidAlt || m?.key?.senderPn || '';
                            if (alt && !alt.endsWith('@lid')) {
                                msgRealPhone = normalizePhone(alt);
                            }
                        }
                        if (!msgPushName && !m?.key?.fromMe && m?.pushName && !/^\d+$/.test(String(m.pushName).trim())) {
                            msgPushName = String(m.pushName).trim();
                        }
                        const who = m?.key?.fromMe ? 'Atendente' : 'Contato';
                        const msg = m?.message || {};
                        const text = msg.conversation
                            || msg.extendedTextMessage?.text
                            || msg.imageMessage?.caption
                            || msg.videoMessage?.caption
                            || msg.documentMessage?.caption
                            || '';
                        return text ? `${who}: ${text}` : '';
                    })
                    .filter(Boolean)
                    .reverse()
                    .join('\n');

                return {
                    contactName: contactName || msgPushName,
                    finalPhone: msgRealPhone || phone,
                    messagesText,
                    chatLabels
                };
            }));

            for (const item of results) {
                if (item.messagesText || item.chatLabels.length > 0) {
                    chatsWithMessages++;
                    if (geminiQueue.length < 12) {
                        geminiQueue.push(item);
                    }
                }
            }
        }

        for (const item of geminiQueue) {
            const { contactName, finalPhone, messagesText, chatLabels } = item;

            const extracted = await extractSubscriptionsWithGemini(contactName, finalPhone, messagesText, chatLabels);
            const subs = Array.isArray(extracted?.subscriptions) ? extracted.subscriptions : [];
            const rawExtractedName = String(extracted?.name || contactName || '').trim();
            const invalidNames = ['cliente', 'desconhecido', 'não informado', 'nao informado', 'usuário', 'usuario', 'contato'];
            const cleanExtractedName = (invalidNames.includes(rawExtractedName.toLowerCase()) || /^\d+$/.test(rawExtractedName))
                ? ''
                : rawExtractedName;

            for (const sub of subs) {
                const streamingService = String(sub.streamingService || '').trim();
                if (!streamingService) continue;

                const purchaseDate = String(sub.purchaseDate || '');
                const resolvedPhone = normalizePhone(extracted.phone || finalPhone);
                const exists = await WhatsappSuggestion.findOne({
                    userId: req.userId,
                    phone: resolvedPhone,
                    streamingService,
                    purchaseDate,
                    status: { $in: ['pending', 'approved'] }
                });
                if (exists) continue;

                await WhatsappSuggestion.create({
                    id: crypto.randomUUID(),
                    userId: req.userId,
                    name: cleanExtractedName,
                    phone: resolvedPhone,
                    streamingService,
                    category: String(sub.category || '').trim(),
                    planValue: Number(sub.planValue) || 0,
                    purchaseDate,
                    dueDate: String(sub.dueDate || ''),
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
            chatsChecked: directChats.length,
            chatsWithMessages,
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

// 8. Send a single renewal message manually via button click (with per-instance daily limit)
app.post('/api/whatsapp/send-renewal', requireAuth, async (req, res) => {
    const { phone, message, instanceId } = req.body || {};
    const cleanPhone = String(phone || '').replace(/\D/g, '');
    if (!cleanPhone || !message || !String(message).trim()) {
        return res.status(400).json({ error: 'Telefone e mensagem são obrigatórios.' });
    }

    const formattedNumber = cleanPhone.length <= 11 ? `55${cleanPhone}` : cleanPhone;

    try {
        const instance = instanceId
            ? await WhatsappInstance.findOne({ id: instanceId, userId: req.userId, status: 'connected' })
            : (await WhatsappInstance.findOne({ userId: req.userId, status: 'connected', role: 'sender' })
                || await WhatsappInstance.findOne({ userId: req.userId, status: 'connected' }));

        if (!instance) {
            return res.status(400).json({ error: 'Nenhum WhatsApp conectado disponível para envio.' });
        }

        const today = new Date().toISOString().slice(0, 10);
        const dailyLimit = Number(process.env.WHATSAPP_DAILY_LIMIT || 50);
        if (instance.dailySentDate !== today) {
            instance.dailySentDate = today;
            instance.dailySentCount = 0;
        }
        if (instance.dailySentCount >= dailyLimit) {
            return res.status(429).json({
                error: `Limite diário (${dailyLimit} msgs) atingido para "${instance.label}". Selecione outro WhatsApp conectado.`
            });
        }

        await evolutionRequest(`/message/sendText/${instance.instanceName}`, {
            method: 'POST',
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
