const express = require('express');
const cors = require('cors');
const net = require('net');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const odooRoutes = require('./routes/odoo');

const app = express();
const PORT = process.env.PORT || 3001;

// Carpeta de datos persistentes
const DATA_DIR = path.join(__dirname, 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'odoo-config.json');

// Crear directorio de datos si no existe
if (!require('fs').existsSync(DATA_DIR)) {
  require('fs').mkdirSync(DATA_DIR, { recursive: true });
}

// Cargar configuración de Odoo desde archivo o variables de entorno
let odooConfig = {
  url: process.env.ODOO_URL || '',
  db: process.env.ODOO_DB || '',
  username: process.env.ODOO_USERNAME || '',
  password: process.env.ODOO_PASSWORD || ''
};

// Intentar cargar configuración guardada
try {
  if (fs.existsSync(CONFIG_FILE)) {
    const savedConfig = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    odooConfig = { ...odooConfig, ...savedConfig };
  }
} catch (error) {
  console.log('No se pudo cargar configuración guardada, usando valores por defecto');
}

// Función para obtener la configuración actual de Odoo
function getOdooConfig() {
  return odooConfig;
}

// Exportar para uso en routes
app.locals.getOdooConfig = getOdooConfig;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Credenciales de acceso
const AUTH_USER = 'witdata';
const AUTH_PASS = 'admin_wit_v1';

// Endpoints para configuración de Odoo
app.get('/api/config', (req, res) => {
  // Devolver configuración sin la contraseña completa por seguridad
  res.json({
    success: true,
    config: {
      url: odooConfig.url,
      db: odooConfig.db,
      username: odooConfig.username,
      password: odooConfig.password ? '••••••••' : ''
    }
  });
});

app.post('/api/config', (req, res) => {
  try {
    const { url, db, username, password } = req.body;
    
    // Actualizar solo los campos proporcionados
    if (url !== undefined) odooConfig.url = url;
    if (db !== undefined) odooConfig.db = db;
    if (username !== undefined) odooConfig.username = username;
    if (password !== undefined && password !== '••••••••') odooConfig.password = password;
    
    // Guardar en archivo
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(odooConfig, null, 2));
    
    res.json({ success: true, message: 'Configuración guardada correctamente' });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Error al guardar configuración' });
  }
});

// Endpoint para obtener configuración real (para mostrar en formulario)
app.get('/api/config/full', (req, res) => {
  res.json({
    success: true,
    config: odooConfig
  });
});

// Rutas
app.use('/api', odooRoutes);

// Endpoint de autenticación
app.post('/auth/login', (req, res) => {
  const { username, password } = req.body;
  
  if (username === AUTH_USER && password === AUTH_PASS) {
    res.json({ success: true, message: 'Login exitoso' });
  } else {
    res.status(401).json({ success: false, error: 'Credenciales inválidas' });
  }
});

// Página de login
app.get('/login', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Login - Odoo API</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { 
          font-family: 'Segoe UI', system-ui, sans-serif; 
          background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #e4e4e7;
        }
        .login-container {
          background: rgba(255,255,255,0.05);
          border: 1px solid rgba(255,255,255,0.1);
          border-radius: 20px;
          padding: 3rem;
          width: 100%;
          max-width: 400px;
          backdrop-filter: blur(10px);
        }
        .logo {
          text-align: center;
          margin-bottom: 2rem;
        }
        .logo h1 {
          font-size: 2rem;
          background: linear-gradient(90deg, #4ade80, #22d3ee);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        }
        .logo p {
          color: #71717a;
          margin-top: 0.5rem;
        }
        .form-group {
          margin-bottom: 1.5rem;
        }
        .form-group label {
          display: block;
          margin-bottom: 0.5rem;
          font-weight: 500;
          color: #d4d4d8;
        }
        .form-group input {
          width: 100%;
          padding: 0.875rem 1rem;
          background: rgba(0,0,0,0.3);
          border: 1px solid rgba(255,255,255,0.15);
          border-radius: 10px;
          color: #fff;
          font-size: 1rem;
          transition: all 0.2s;
        }
        .form-group input:focus {
          outline: none;
          border-color: #4ade80;
          box-shadow: 0 0 0 3px rgba(74, 222, 128, 0.1);
        }
        .form-group input::placeholder {
          color: #71717a;
        }
        .btn-login {
          width: 100%;
          padding: 1rem;
          background: linear-gradient(135deg, #4ade80, #22d3ee);
          border: none;
          border-radius: 10px;
          color: #000;
          font-size: 1rem;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
        }
        .btn-login:hover {
          transform: translateY(-2px);
          box-shadow: 0 10px 30px rgba(74, 222, 128, 0.3);
        }
        .btn-login:disabled {
          opacity: 0.5;
          cursor: not-allowed;
          transform: none;
        }
        .error-msg {
          background: rgba(239, 68, 68, 0.1);
          border: 1px solid #ef4444;
          color: #ef4444;
          padding: 0.75rem 1rem;
          border-radius: 8px;
          margin-bottom: 1.5rem;
          display: none;
          text-align: center;
        }
        .error-msg.show { display: block; }
        .icon-lock {
          width: 60px;
          height: 60px;
          background: linear-gradient(135deg, #4ade80, #22d3ee);
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 1rem;
          font-size: 1.5rem;
        }
      </style>
    </head>
    <body>
      <div class="login-container">
        <div class="logo">
          <div class="icon-lock">🔐</div>
          <h1>Odoo API</h1>
          <p>Ingresa tus credenciales</p>
        </div>
        
        <div id="error-msg" class="error-msg"></div>
        
        <form id="login-form" onsubmit="handleLogin(event)">
          <div class="form-group">
            <label>Usuario</label>
            <input type="text" id="username" placeholder="Ingresa tu usuario" required autocomplete="username">
          </div>
          <div class="form-group">
            <label>Contraseña</label>
            <input type="password" id="password" placeholder="Ingresa tu contraseña" required autocomplete="current-password">
          </div>
          <button type="submit" class="btn-login" id="btn-submit">
            Iniciar Sesión
          </button>
        </form>
      </div>

      <script>
        // Verificar si ya está autenticado
        if (localStorage.getItem('odoo_api_auth') === 'true') {
          window.location.href = '/';
        }

        async function handleLogin(e) {
          e.preventDefault();
          const btn = document.getElementById('btn-submit');
          const errorMsg = document.getElementById('error-msg');
          
          btn.disabled = true;
          btn.textContent = 'Verificando...';
          errorMsg.classList.remove('show');
          
          const username = document.getElementById('username').value;
          const password = document.getElementById('password').value;
          
          try {
            const response = await fetch('/auth/login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ username, password })
            });
            
            const result = await response.json();
            
            if (result.success) {
              localStorage.setItem('odoo_api_auth', 'true');
              localStorage.setItem('odoo_api_user', username);
              window.location.href = '/';
            } else {
              errorMsg.textContent = result.error || 'Credenciales inválidas';
              errorMsg.classList.add('show');
            }
          } catch (error) {
            errorMsg.textContent = 'Error de conexión';
            errorMsg.classList.add('show');
          }
          
          btn.disabled = false;
          btn.textContent = 'Iniciar Sesión';
        }
      </script>
    </body>
    </html>
  `);
});

// Página principal con formularios
app.get('/', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Odoo API</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { 
          font-family: 'Segoe UI', system-ui, sans-serif; 
          background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
          min-height: 100vh;
          color: #e4e4e7;
          padding: 2rem;
        }
        .container { max-width: 900px; margin: 0 auto; }
        h1 { 
          font-size: 2.5rem; 
          margin-bottom: 0.5rem;
          background: linear-gradient(90deg, #4ade80, #22d3ee);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        }
        .status { 
          display: inline-flex;
          align-items: center;
          gap: 0.5rem;
          background: rgba(74, 222, 128, 0.1);
          border: 1px solid #4ade80;
          padding: 0.5rem 1rem;
          border-radius: 2rem;
          margin-bottom: 2rem;
        }
        .status-dot { 
          width: 10px; height: 10px; 
          background: #4ade80; 
          border-radius: 50%;
          animation: pulse 2s infinite;
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
        .tabs {
          display: flex;
          gap: 0.5rem;
          margin-bottom: 1.5rem;
        }
        .tab {
          padding: 0.75rem 1.5rem;
          background: rgba(255,255,255,0.05);
          border: 1px solid rgba(255,255,255,0.1);
          border-radius: 8px;
          cursor: pointer;
          transition: all 0.2s;
          color: #a1a1aa;
        }
        .tab:hover { background: rgba(255,255,255,0.1); }
        .tab.active {
          background: linear-gradient(135deg, #4ade80, #22d3ee);
          color: #000;
          font-weight: 600;
          border-color: transparent;
        }
        .form-section {
          display: none;
          background: rgba(255,255,255,0.05);
          border: 1px solid rgba(255,255,255,0.1);
          border-radius: 16px;
          padding: 2rem;
        }
        .form-section.active { display: block; }
        .form-section h2 {
          margin-bottom: 1.5rem;
          display: flex;
          align-items: center;
          gap: 0.75rem;
        }
        .form-group {
          margin-bottom: 1.25rem;
        }
        .form-group label {
          display: block;
          margin-bottom: 0.5rem;
          font-weight: 500;
          color: #d4d4d8;
        }
        .form-group input {
          width: 100%;
          padding: 0.75rem 1rem;
          background: rgba(0,0,0,0.3);
          border: 1px solid rgba(255,255,255,0.15);
          border-radius: 8px;
          color: #fff;
          font-size: 1rem;
          transition: border-color 0.2s;
        }
        .form-group input:focus {
          outline: none;
          border-color: #4ade80;
        }
        .form-group input::placeholder {
          color: #71717a;
        }
        .form-row {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 1rem;
        }
        .btn {
          padding: 0.875rem 2rem;
          border: none;
          border-radius: 8px;
          font-size: 1rem;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
          display: inline-flex;
          align-items: center;
          gap: 0.5rem;
        }
        .btn-primary {
          background: linear-gradient(135deg, #4ade80, #22d3ee);
          color: #000;
        }
        .btn-primary:hover {
          transform: translateY(-2px);
          box-shadow: 0 10px 30px rgba(74, 222, 128, 0.3);
        }
        .btn-primary:disabled {
          opacity: 0.5;
          cursor: not-allowed;
          transform: none;
        }
        .result {
          margin-top: 1.5rem;
          padding: 1rem;
          border-radius: 8px;
          display: none;
        }
        .result.success {
          display: block;
          background: rgba(74, 222, 128, 0.1);
          border: 1px solid #4ade80;
        }
        .result.error {
          display: block;
          background: rgba(239, 68, 68, 0.1);
          border: 1px solid #ef4444;
        }
        .result pre {
          background: rgba(0,0,0,0.3);
          padding: 1rem;
          border-radius: 6px;
          margin-top: 0.5rem;
          overflow-x: auto;
        }
        .result code { color: #4ade80; }
        .order-line {
          background: rgba(0,0,0,0.2);
          padding: 1rem;
          border-radius: 8px;
          margin-bottom: 1rem;
          position: relative;
        }
        .order-line-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 1rem;
        }
        .btn-remove {
          background: rgba(239, 68, 68, 0.2);
          color: #ef4444;
          border: 1px solid #ef4444;
          padding: 0.25rem 0.75rem;
          border-radius: 4px;
          cursor: pointer;
          font-size: 0.8rem;
        }
        .btn-add-line {
          background: rgba(74, 222, 128, 0.1);
          color: #4ade80;
          border: 1px solid #4ade80;
          padding: 0.5rem 1rem;
          border-radius: 6px;
          cursor: pointer;
          margin-bottom: 1.5rem;
        }
        .icon { font-size: 1.5rem; }
        .required { color: #ef4444; }
        .header-row {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 1rem;
        }
        .user-info {
          display: flex;
          align-items: center;
          gap: 1rem;
          background: rgba(255,255,255,0.05);
          padding: 0.5rem 1rem;
          border-radius: 8px;
          border: 1px solid rgba(255,255,255,0.1);
        }
        #user-display {
          color: #a1a1aa;
          font-size: 0.9rem;
        }
        #username-display {
          color: #4ade80;
          font-weight: 500;
        }
        .btn-logout {
          background: rgba(239, 68, 68, 0.1);
          color: #ef4444;
          border: 1px solid rgba(239, 68, 68, 0.3);
          padding: 0.5rem 1rem;
          border-radius: 6px;
          cursor: pointer;
          font-size: 0.85rem;
          transition: all 0.2s;
        }
        .btn-logout:hover {
          background: rgba(239, 68, 68, 0.2);
          border-color: #ef4444;
        }
        .btn-test {
          background: rgba(139, 92, 246, 0.1);
          color: #a78bfa;
          border: 1px solid rgba(139, 92, 246, 0.3);
          padding: 0.875rem 1.5rem;
          border-radius: 8px;
          cursor: pointer;
          font-size: 1rem;
          font-weight: 500;
          transition: all 0.2s;
        }
        .btn-test:hover {
          background: rgba(139, 92, 246, 0.2);
          border-color: #a78bfa;
        }
        .btn-test:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .config-status {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          padding: 0.75rem 1rem;
          border-radius: 8px;
          margin-bottom: 1.5rem;
        }
        .config-status.connected {
          background: rgba(74, 222, 128, 0.1);
          border: 1px solid rgba(74, 222, 128, 0.3);
          color: #4ade80;
        }
        .config-status.disconnected {
          background: rgba(251, 191, 36, 0.1);
          border: 1px solid rgba(251, 191, 36, 0.3);
          color: #fbbf24;
        }
        .select-container {
          position: relative;
        }
        .select-input {
          width: 100%;
          padding: 0.75rem 1rem;
          background: rgba(0,0,0,0.3);
          border: 1px solid rgba(255,255,255,0.15);
          border-radius: 8px;
          color: #fff;
          font-size: 1rem;
          cursor: pointer;
          transition: border-color 0.2s;
        }
        .select-input:focus {
          outline: none;
          border-color: #4ade80;
        }
        .select-dropdown {
          position: absolute;
          top: 100%;
          left: 0;
          right: 0;
          background: #1e293b;
          border: 1px solid rgba(255,255,255,0.15);
          border-radius: 8px;
          margin-top: 4px;
          max-height: 250px;
          overflow-y: auto;
          z-index: 100;
          display: none;
        }
        .select-dropdown.show {
          display: block;
        }
        .select-search {
          width: 100%;
          padding: 0.75rem 1rem;
          background: rgba(0,0,0,0.3);
          border: none;
          border-bottom: 1px solid rgba(255,255,255,0.1);
          color: #fff;
          font-size: 0.9rem;
        }
        .select-search:focus {
          outline: none;
        }
        .select-search::placeholder {
          color: #71717a;
        }
        .select-option {
          padding: 0.75rem 1rem;
          cursor: pointer;
          display: flex;
          justify-content: space-between;
          align-items: center;
          transition: background 0.15s;
        }
        .select-option:hover {
          background: rgba(74, 222, 128, 0.1);
        }
        .select-option.selected {
          background: rgba(74, 222, 128, 0.2);
        }
        .select-option-id {
          background: rgba(255,255,255,0.1);
          padding: 0.2rem 0.5rem;
          border-radius: 4px;
          font-size: 0.75rem;
          color: #a1a1aa;
        }
        .select-option-name {
          flex: 1;
          margin-right: 0.5rem;
        }
        .select-option-detail {
          font-size: 0.8rem;
          color: #71717a;
        }
        .select-loading, .select-empty {
          padding: 1rem;
          text-align: center;
          color: #71717a;
        }
        .data-table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 1rem;
        }
        .data-table th, .data-table td {
          padding: 0.75rem 1rem;
          text-align: left;
          border-bottom: 1px solid rgba(255,255,255,0.1);
        }
        .data-table th {
          background: rgba(0,0,0,0.3);
          font-weight: 600;
          color: #d4d4d8;
          font-size: 0.85rem;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        .data-table tr:hover {
          background: rgba(255,255,255,0.03);
        }
        .data-table td {
          font-size: 0.9rem;
        }
        .badge {
          display: inline-block;
          padding: 0.25rem 0.75rem;
          border-radius: 9999px;
          font-size: 0.75rem;
          font-weight: 500;
        }
        .badge-draft { background: rgba(251, 191, 36, 0.2); color: #fbbf24; }
        .badge-sent { background: rgba(59, 130, 246, 0.2); color: #3b82f6; }
        .badge-sale { background: rgba(74, 222, 128, 0.2); color: #4ade80; }
        .badge-done { background: rgba(74, 222, 128, 0.2); color: #4ade80; }
        .badge-cancel { background: rgba(239, 68, 68, 0.2); color: #ef4444; }
        .badge-posted { background: rgba(74, 222, 128, 0.2); color: #4ade80; }
        .badge-paid { background: rgba(34, 211, 238, 0.2); color: #22d3ee; }
        .badge-not_paid { background: rgba(251, 191, 36, 0.2); color: #fbbf24; }
        .badge-partial { background: rgba(139, 92, 246, 0.2); color: #a78bfa; }
        .filter-row {
          display: flex;
          gap: 1rem;
          align-items: flex-end;
          margin-bottom: 1.5rem;
          flex-wrap: wrap;
        }
        .filter-group {
          flex: 1;
          min-width: 200px;
        }
        .filter-group label {
          display: block;
          margin-bottom: 0.5rem;
          font-size: 0.85rem;
          color: #a1a1aa;
        }
        .btn-filter {
          background: rgba(59, 130, 246, 0.2);
          color: #3b82f6;
          border: 1px solid rgba(59, 130, 246, 0.3);
          padding: 0.75rem 1.5rem;
          border-radius: 8px;
          cursor: pointer;
          font-size: 0.9rem;
          transition: all 0.2s;
        }
        .btn-filter:hover {
          background: rgba(59, 130, 246, 0.3);
        }
        .consulta-tabs {
          display: flex;
          gap: 0.5rem;
          margin-bottom: 1.5rem;
        }
        .consulta-tab {
          padding: 0.5rem 1rem;
          background: rgba(255,255,255,0.05);
          border: 1px solid rgba(255,255,255,0.1);
          border-radius: 6px;
          cursor: pointer;
          color: #a1a1aa;
          font-size: 0.9rem;
        }
        .consulta-tab.active {
          background: rgba(59, 130, 246, 0.2);
          color: #3b82f6;
          border-color: rgba(59, 130, 246, 0.3);
        }
        .consulta-content {
          display: none;
        }
        .consulta-content.active {
          display: block;
        }
        .table-container {
          overflow-x: auto;
          max-height: 400px;
          overflow-y: auto;
        }
        .no-data {
          text-align: center;
          padding: 2rem;
          color: #71717a;
        }
        .endpoint { 
          background: rgba(0,0,0,0.2);
          border: 1px solid rgba(255,255,255,0.1);
          border-radius: 12px;
          padding: 1.5rem;
          margin-bottom: 1rem;
        }
        .endpoint h3 { 
          display: flex;
          align-items: center;
          gap: 0.75rem;
          margin-bottom: 0.75rem;
        }
        .method { 
          font-size: 0.75rem;
          padding: 0.25rem 0.75rem;
          border-radius: 4px;
          font-weight: 600;
        }
        .post { background: #f59e0b; color: #000; }
        .get { background: #22d3ee; color: #000; }
        .url { 
          font-family: monospace;
          background: rgba(0,0,0,0.3);
          padding: 0.5rem 1rem;
          border-radius: 6px;
          font-size: 0.9rem;
          color: #a5f3fc;
          display: inline-block;
        }
        .desc { color: #a1a1aa; margin-top: 0.75rem; font-size: 0.9rem; }
        .api-pre { 
          background: #0f172a;
          padding: 1rem;
          border-radius: 8px;
          overflow-x: auto;
          margin-top: 1rem;
          font-size: 0.8rem;
          border: 1px solid rgba(255,255,255,0.1);
        }
        .api-pre code { color: #4ade80; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header-row">
          <div>
            <h1>Odoo API</h1>
            <p style="color:#a1a1aa;">Integración con Odoo CRM y Ventas</p>
          </div>
          <div class="user-info">
            <span id="user-display">👤 <span id="username-display"></span></span>
            <button class="btn-logout" onclick="logout()">Cerrar Sesión</button>
          </div>
        </div>
        
        <div class="status">
          <span class="status-dot"></span>
          <span>Servidor activo en puerto ${PORT}</span>
        </div>

        <div class="tabs">
          <div class="tab active" onclick="showTab('docs')">Documentación</div>
          <div class="tab" onclick="showTab('crm')">Oportunidades (CRM)</div>
          <div class="tab" onclick="showTab('partner')">Crear Cliente</div>
          <div class="tab" onclick="showTab('sales')">Crear Venta</div>
          <div class="tab" onclick="showTab('consultas')">📋 Consultas</div>
          <div class="tab" onclick="showTab('config')">⚙️ Configuración</div>
        </div>

        <!-- Documentación API -->
        <div id="docs-section" class="form-section active">
          <h2><span class="icon">📚</span> Documentación de la API</h2>
          
          <div class="endpoint">
            <h3><span class="method get">GET</span> Health Check</h3>
            <div class="url">/health</div>
            <p class="desc">Verifica el estado del servidor</p>
            <pre class="api-pre"><code>{
  "status": "ok",
  "message": "Servidor funcionando correctamente",
  "port": "${PORT}"
}</code></pre>
          </div>

          <div class="endpoint">
            <h3><span class="method post">POST</span> Crear Lead en CRM</h3>
            <div class="url">/api/crm</div>
            <p class="desc">Crea un nuevo lead/oportunidad en el módulo CRM de Odoo</p>
            <p style="margin-top: 1rem; color: #d4d4d8; font-weight: 500;">Request:</p>
            <pre class="api-pre"><code>{
  "name": "Nombre del lead",      // Requerido
  "email": "email@ejemplo.com",   // Opcional
  "phone": "+54 11 1234-5678"     // Opcional
}</code></pre>
            <p style="margin-top: 1rem; color: #d4d4d8; font-weight: 500;">Response:</p>
            <pre class="api-pre"><code>{
  "success": true,
  "lead_id": 123
}</code></pre>
          </div>

          <div class="endpoint">
            <h3><span class="method post">POST</span> Crear Orden de Venta</h3>
            <div class="url">/api/sales</div>
            <p class="desc">Crea una nueva orden de venta en el módulo Ventas de Odoo</p>
            <p style="margin-top: 1rem; color: #d4d4d8; font-weight: 500;">Request:</p>
            <pre class="api-pre"><code>{
  "partner_id": 1,                  // Requerido - ID del cliente
  "order_lines": [                  // Requerido - Array de productos
    {
      "product_id": 1,              // Requerido - ID del producto
      "quantity": 2,                // Requerido - Cantidad
      "price_unit": 100.00          // Opcional - Precio unitario
    }
  ]
}</code></pre>
            <p style="margin-top: 1rem; color: #d4d4d8; font-weight: 500;">Response:</p>
            <pre class="api-pre"><code>{
  "success": true,
  "order_id": 456
}</code></pre>
          </div>

          <div class="endpoint" style="background: rgba(74, 222, 128, 0.05); border-color: rgba(74, 222, 128, 0.2);">
            <h3 style="color: #4ade80;">Ejemplo con cURL</h3>
            <p class="desc">Crear un lead usando la terminal:</p>
            <pre class="api-pre"><code>curl -X POST http://localhost:${PORT}/api/crm \\
  -H "Content-Type: application/json" \\
  -d '{"name": "Test Lead", "email": "test@example.com"}'</code></pre>
          </div>
        </div>

        <!-- Formulario CRM - Oportunidades -->
        <div id="crm-section" class="form-section">
          <h2><span class="icon">💼</span> Crear nueva Oportunidad</h2>
          <form id="crm-form" onsubmit="submitCRM(event)">
            <div class="form-group">
              <label>Nombre de la Oportunidad <span class="required">*</span></label>
              <input type="text" id="crm-name" placeholder="Ej: Venta de servicios - Empresa ABC" required>
            </div>
            
            <h3 style="margin: 1.5rem 0 1rem; color: #d4d4d8; font-size: 1rem;">Información de Contacto</h3>
            <div class="form-row">
              <div class="form-group">
                <label>Nombre del Contacto</label>
                <input type="text" id="crm-contact-name" placeholder="Ej: Juan Pérez">
              </div>
              <div class="form-group">
                <label>Cargo / Función</label>
                <input type="text" id="crm-function" placeholder="Ej: Gerente de Compras">
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Email</label>
                <input type="email" id="crm-email" placeholder="email@ejemplo.com">
              </div>
              <div class="form-group">
                <label>Teléfono</label>
                <input type="tel" id="crm-phone" placeholder="+54 11 1234-5678">
              </div>
            </div>
            
            <h3 style="margin: 1.5rem 0 1rem; color: #d4d4d8; font-size: 1rem;">Información Comercial</h3>
            <div class="form-row">
              <div class="form-group">
                <label>Ingreso Esperado ($)</label>
                <input type="number" id="crm-expected-revenue" placeholder="Ej: 10000" step="0.01" min="0">
              </div>
              <div class="form-group">
                <label>Probabilidad (%)</label>
                <input type="number" id="crm-probability" placeholder="Ej: 50" min="0" max="100">
              </div>
            </div>
            <div class="form-group">
              <label>Fecha de Cierre Esperada</label>
              <input type="date" id="crm-deadline" style="color-scheme: dark;">
            </div>
            
            <h3 style="margin: 1.5rem 0 1rem; color: #d4d4d8; font-size: 1rem;">Notas</h3>
            <div class="form-group">
              <label>Descripción / Notas Internas</label>
              <textarea id="crm-description" rows="4" placeholder="Descripción detallada de la oportunidad, requerimientos del cliente, notas internas..." style="width: 100%; padding: 0.75rem 1rem; background: rgba(0,0,0,0.3); border: 1px solid rgba(255,255,255,0.15); border-radius: 8px; color: #fff; font-size: 1rem; resize: vertical; font-family: inherit;"></textarea>
            </div>
            
            <button type="submit" class="btn btn-primary" id="crm-submit">
              <span>Crear Oportunidad</span>
            </button>
          </form>
          <div id="crm-result" class="result"></div>
        </div>

        <!-- Formulario Partners -->
        <div id="partner-section" class="form-section">
          <h2><span class="icon">👥</span> Crear nuevo Cliente</h2>
          <form id="partner-form" onsubmit="submitPartner(event)">
            <div class="form-group">
              <label>Nombre / Razón Social <span class="required">*</span></label>
              <input type="text" id="partner-name" placeholder="Ej: Juan Pérez o Empresa S.A." required>
            </div>
            <div class="form-group">
              <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer;">
                <input type="checkbox" id="partner-is-company" style="width: auto;">
                <span>Es una empresa</span>
              </label>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Email</label>
                <input type="email" id="partner-email" placeholder="email@ejemplo.com">
              </div>
              <div class="form-group">
                <label>Teléfono</label>
                <input type="tel" id="partner-phone" placeholder="+54 11 1234-5678">
              </div>
            </div>
            <div class="form-group">
              <label>Dirección</label>
              <input type="text" id="partner-street" placeholder="Calle y número">
            </div>
            <div class="form-group">
              <label>Ciudad</label>
              <input type="text" id="partner-city" placeholder="Ciudad">
            </div>
            <button type="submit" class="btn btn-primary" id="partner-submit">
              <span>Crear Cliente</span>
            </button>
          </form>
          <div id="partner-result" class="result"></div>
        </div>

        <!-- Formulario Ventas -->
        <div id="sales-section" class="form-section">
          <h2><span class="icon">🛒</span> Crear Orden de Venta</h2>
          <form id="sales-form" onsubmit="submitSales(event)">
            <div class="form-group">
              <label>Cliente (Partner) <span class="required">*</span></label>
              <div class="select-container" id="partner-select">
                <input type="text" class="select-input" id="sales-partner-display" placeholder="Seleccionar cliente..." readonly onclick="toggleDropdown('partner')">
                <input type="hidden" id="sales-partner" required>
                <div class="select-dropdown" id="partner-dropdown">
                  <input type="text" class="select-search" placeholder="Buscar por nombre o email..." oninput="searchPartners(this.value)">
                  <div id="partner-options" class="select-options">
                    <div class="select-loading">Cargando clientes...</div>
                  </div>
                </div>
              </div>
            </div>
            
            <h3 style="margin: 1.5rem 0 1rem; color: #d4d4d8;">Líneas de pedido</h3>
            <div id="order-lines">
              <div class="order-line" data-line="0">
                <div class="order-line-header">
                  <span style="font-weight: 500;">Producto #1</span>
                </div>
                <div class="form-group">
                  <label>Producto <span class="required">*</span></label>
                  <div class="select-container product-select-container">
                    <input type="text" class="select-input product-display" placeholder="Seleccionar producto..." readonly onclick="toggleProductDropdown(this)">
                    <input type="hidden" class="product-id" required>
                    <div class="select-dropdown product-dropdown">
                      <input type="text" class="select-search" placeholder="Buscar producto..." oninput="searchProducts(this)">
                      <div class="product-options select-options">
                        <div class="select-loading">Cargando productos...</div>
                      </div>
                    </div>
                  </div>
                </div>
                <div class="form-row">
                  <div class="form-group">
                    <label>Cantidad <span class="required">*</span></label>
                    <input type="number" class="quantity" placeholder="Ej: 2" required min="1" value="1">
                  </div>
                  <div class="form-group">
                    <label>Precio Unitario</label>
                    <input type="number" class="price-unit" placeholder="Ej: 100.00" step="0.01" min="0">
                  </div>
                </div>
              </div>
            </div>
            
            <button type="button" class="btn-add-line" onclick="addOrderLine()">+ Agregar otro producto</button>
            
            <button type="submit" class="btn btn-primary" id="sales-submit">
              <span>Crear Orden de Venta</span>
            </button>
          </form>
          <div id="sales-result" class="result"></div>
        </div>

        <!-- Consultas -->
        <div id="consultas-section" class="form-section">
          <h2><span class="icon">📋</span> Consultas</h2>
          <p style="color: #a1a1aa; margin-bottom: 1.5rem;">Lista y filtra órdenes de venta y facturas por cliente</p>
          
          <div class="filter-row">
            <div class="filter-group">
              <label>Filtrar por Cliente</label>
              <div class="select-container" id="filter-partner-select">
                <input type="text" class="select-input" id="filter-partner-display" placeholder="Todos los clientes" readonly onclick="toggleDropdown('filter-partner')">
                <input type="hidden" id="filter-partner-id">
                <div class="select-dropdown" id="filter-partner-dropdown">
                  <input type="text" class="select-search" placeholder="Buscar cliente..." oninput="searchFilterPartners(this.value)">
                  <div id="filter-partner-options" class="select-options">
                    <div class="select-option" onclick="selectFilterPartner(null, 'Todos los clientes')">
                      <span class="select-option-name">Todos los clientes</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <button type="button" class="btn-filter" onclick="loadConsultasData()">
              🔍 Buscar
            </button>
          </div>

          <div class="consulta-tabs">
            <div class="consulta-tab active" onclick="showConsultaTab('orders')">Órdenes de Venta</div>
            <div class="consulta-tab" onclick="showConsultaTab('invoices')">Facturas</div>
          </div>

          <div id="orders-content" class="consulta-content active">
            <div class="table-container">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Número</th>
                    <th>Cliente</th>
                    <th>Fecha</th>
                    <th>Total</th>
                    <th>Estado</th>
                    <th>Facturación</th>
                  </tr>
                </thead>
                <tbody id="orders-table-body">
                  <tr><td colspan="6" class="no-data">Haz clic en "Buscar" para cargar los datos</td></tr>
                </tbody>
              </table>
            </div>
          </div>

          <div id="invoices-content" class="consulta-content">
            <div class="table-container">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Número</th>
                    <th>Cliente</th>
                    <th>Fecha</th>
                    <th>Total</th>
                    <th>Estado</th>
                    <th>Pago</th>
                  </tr>
                </thead>
                <tbody id="invoices-table-body">
                  <tr><td colspan="6" class="no-data">Haz clic en "Buscar" para cargar los datos</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- Configuración de Odoo -->
        <div id="config-section" class="form-section">
          <h2><span class="icon">⚙️</span> Configuración de Odoo</h2>
          <p style="color: #a1a1aa; margin-bottom: 1.5rem;">Configura las credenciales de conexión a tu instancia de Odoo</p>
          
          <form id="config-form" onsubmit="saveConfig(event)">
            <div class="form-group">
              <label>URL de Odoo <span class="required">*</span></label>
              <input type="url" id="config-url" placeholder="https://tu-instancia.odoo.sh" required>
            </div>
            <div class="form-group">
              <label>Base de Datos <span class="required">*</span></label>
              <input type="text" id="config-db" placeholder="nombre_base_datos" required>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Usuario de Odoo <span class="required">*</span></label>
                <input type="text" id="config-username" placeholder="usuario" required>
              </div>
              <div class="form-group">
                <label>Contraseña de Odoo <span class="required">*</span></label>
                <input type="password" id="config-password" placeholder="contraseña" required>
              </div>
            </div>
            
            <div style="display: flex; gap: 1rem; margin-top: 1.5rem;">
              <button type="submit" class="btn btn-primary" id="config-submit">
                <span>Guardar Configuración</span>
              </button>
              <button type="button" class="btn-test" onclick="testOdooConnection()">
                Probar Conexión
              </button>
            </div>
          </form>
          <div id="config-result" class="result"></div>
        </div>
      </div>

      <script>
        // Verificar autenticación
        if (localStorage.getItem('odoo_api_auth') !== 'true') {
          window.location.href = '/login';
        } else {
          document.getElementById('username-display').textContent = localStorage.getItem('odoo_api_user') || 'Usuario';
        }

        function logout() {
          localStorage.removeItem('odoo_api_auth');
          localStorage.removeItem('odoo_api_user');
          window.location.href = '/login';
        }

        // Cargar configuración de Odoo
        async function loadOdooConfig() {
          try {
            const response = await fetch('/api/config/full');
            const result = await response.json();
            if (result.success && result.config) {
              document.getElementById('config-url').value = result.config.url || '';
              document.getElementById('config-db').value = result.config.db || '';
              document.getElementById('config-username').value = result.config.username || '';
              // No mostramos la contraseña real, solo indicamos si existe
              if (result.config.password) {
                document.getElementById('config-password').placeholder = '••••••••';
              }
            }
          } catch (error) {
            console.error('Error cargando configuración:', error);
          }
        }

        // Guardar configuración de Odoo
        async function saveConfig(e) {
          e.preventDefault();
          const btn = document.getElementById('config-submit');
          const resultDiv = document.getElementById('config-result');
          
          btn.disabled = true;
          btn.innerHTML = '<span>Guardando...</span>';
          
          const data = {
            url: document.getElementById('config-url').value,
            db: document.getElementById('config-db').value,
            username: document.getElementById('config-username').value,
            password: document.getElementById('config-password').value
          };

          try {
            const response = await fetch('/api/config', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(data)
            });
            const result = await response.json();
            
            if (result.success) {
              resultDiv.className = 'result success';
              resultDiv.innerHTML = '<strong>Configuración guardada correctamente!</strong>';
            } else {
              resultDiv.className = 'result error';
              resultDiv.innerHTML = '<strong>Error:</strong> ' + (result.error || 'Error al guardar');
            }
          } catch (error) {
            resultDiv.className = 'result error';
            resultDiv.innerHTML = '<strong>Error de conexión:</strong> ' + error.message;
          }
          
          btn.disabled = false;
          btn.innerHTML = '<span>Guardar Configuración</span>';
        }

        // Probar conexión con Odoo
        async function testOdooConnection() {
          const resultDiv = document.getElementById('config-result');
          const btns = document.querySelectorAll('#config-section button');
          
          btns.forEach(btn => btn.disabled = true);
          resultDiv.className = 'result';
          resultDiv.style.display = 'block';
          resultDiv.style.background = 'rgba(139, 92, 246, 0.1)';
          resultDiv.style.border = '1px solid #a78bfa';
          resultDiv.innerHTML = '<strong>Probando conexión...</strong>';

          // Primero guardar la configuración actual
          const data = {
            url: document.getElementById('config-url').value,
            db: document.getElementById('config-db').value,
            username: document.getElementById('config-username').value,
            password: document.getElementById('config-password').value
          };

          try {
            // Guardar primero
            await fetch('/api/config', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(data)
            });

            // Luego probar
            const response = await fetch('/api/test-connection', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' }
            });
            const result = await response.json();
            
            if (result.success) {
              resultDiv.className = 'result success';
              resultDiv.innerHTML = '<strong>Conexión exitosa!</strong><br>UID: ' + result.uid;
            } else {
              resultDiv.className = 'result error';
              resultDiv.innerHTML = '<strong>Error de conexión:</strong> ' + (result.error || 'No se pudo conectar');
            }
          } catch (error) {
            resultDiv.className = 'result error';
            resultDiv.innerHTML = '<strong>Error:</strong> ' + error.message;
          }
          
          btns.forEach(btn => btn.disabled = false);
        }

        // Cargar configuración cuando se muestra la pestaña
        let configLoaded = false;
        let salesDataLoaded = false;
        let partnersCache = [];
        let productsCache = [];

        let lineCount = 1;

        function showTab(tab) {
          document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
          document.querySelectorAll('.form-section').forEach(s => s.classList.remove('active'));
          
          event.target.classList.add('active');
          document.getElementById(tab + '-section').classList.add('active');
          
          // Cargar configuración de Odoo si es la pestaña de configuración
          if (tab === 'config' && !configLoaded) {
            loadOdooConfig();
            configLoaded = true;
          }
          
          // Cargar datos de ventas si es la pestaña de ventas
          if (tab === 'sales' && !salesDataLoaded) {
            loadSalesData();
            salesDataLoaded = true;
          }
          
          // Cargar datos de consultas si es la pestaña de consultas
          if (tab === 'consultas' && !consultasLoaded) {
            loadFilterPartners();
            consultasLoaded = true;
          }
        }

        // Cargar datos para la sección de ventas
        async function loadSalesData() {
          await Promise.all([loadPartners(), loadProducts()]);
        }

        // Cargar partners
        async function loadPartners() {
          try {
            const response = await fetch('/api/partners');
            const result = await response.json();
            if (result.success) {
              partnersCache = result.partners;
              renderPartnerOptions(partnersCache);
            } else {
              document.getElementById('partner-options').innerHTML = '<div class="select-empty">Error: ' + result.error + '</div>';
            }
          } catch (error) {
            document.getElementById('partner-options').innerHTML = '<div class="select-empty">Error de conexión</div>';
          }
        }

        // Cargar productos
        async function loadProducts() {
          try {
            const response = await fetch('/api/products');
            const result = await response.json();
            if (result.success) {
              productsCache = result.products;
              document.querySelectorAll('.product-options').forEach(container => {
                renderProductOptions(container, productsCache);
              });
            }
          } catch (error) {
            document.querySelectorAll('.product-options').forEach(container => {
              container.innerHTML = '<div class="select-empty">Error de conexión</div>';
            });
          }
        }

        // Renderizar opciones de partners
        function renderPartnerOptions(partners) {
          const container = document.getElementById('partner-options');
          if (partners.length === 0) {
            container.innerHTML = '<div class="select-empty">No se encontraron clientes</div>';
            return;
          }
          container.innerHTML = partners.map(p => \`
            <div class="select-option" onclick="selectPartner(\${p.id}, '\${escapeHtml(p.name)}')">
              <span class="select-option-name">\${escapeHtml(p.name)}</span>
              <span class="select-option-detail">\${escapeHtml(p.email)}</span>
              <span class="select-option-id">ID: \${p.id}</span>
            </div>
          \`).join('');
        }

        // Renderizar opciones de productos
        function renderProductOptions(container, products) {
          if (products.length === 0) {
            container.innerHTML = '<div class="select-empty">No se encontraron productos</div>';
            return;
          }
          container.innerHTML = products.map(p => \`
            <div class="select-option" onclick="selectProduct(this, \${p.id}, '\${escapeHtml(p.name)}', \${p.price})">
              <span class="select-option-name">\${escapeHtml(p.name)}\${p.code ? ' [' + escapeHtml(p.code) + ']' : ''}</span>
              <span class="select-option-detail">$\${p.price.toFixed(2)}</span>
              <span class="select-option-id">ID: \${p.id}</span>
            </div>
          \`).join('');
        }

        // Escapar HTML para prevenir XSS
        function escapeHtml(text) {
          if (!text) return '';
          return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
        }

        // Toggle dropdown de partner
        function toggleDropdown(type) {
          const dropdown = document.getElementById(type + '-dropdown');
          const isOpen = dropdown.classList.contains('show');
          
          // Cerrar todos los dropdowns
          document.querySelectorAll('.select-dropdown').forEach(d => d.classList.remove('show'));
          
          if (!isOpen) {
            dropdown.classList.add('show');
            dropdown.querySelector('.select-search').focus();
          }
        }

        // Toggle dropdown de producto
        function toggleProductDropdown(input) {
          const container = input.closest('.product-select-container');
          const dropdown = container.querySelector('.product-dropdown');
          const isOpen = dropdown.classList.contains('show');
          
          // Cerrar todos los dropdowns
          document.querySelectorAll('.select-dropdown').forEach(d => d.classList.remove('show'));
          
          if (!isOpen) {
            dropdown.classList.add('show');
            dropdown.querySelector('.select-search').focus();
          }
        }

        // Seleccionar partner
        function selectPartner(id, name) {
          document.getElementById('sales-partner').value = id;
          document.getElementById('sales-partner-display').value = name + ' (ID: ' + id + ')';
          document.getElementById('partner-dropdown').classList.remove('show');
        }

        // Seleccionar producto
        function selectProduct(option, id, name, price) {
          const container = option.closest('.product-select-container');
          container.querySelector('.product-id').value = id;
          container.querySelector('.product-display').value = name + ' (ID: ' + id + ')';
          
          // Auto-completar precio si está vacío
          const priceInput = container.closest('.order-line').querySelector('.price-unit');
          if (!priceInput.value) {
            priceInput.value = price.toFixed(2);
          }
          
          container.querySelector('.product-dropdown').classList.remove('show');
        }

        // Buscar partners
        let partnerSearchTimeout;
        async function searchPartners(query) {
          clearTimeout(partnerSearchTimeout);
          partnerSearchTimeout = setTimeout(async () => {
            if (query.length < 2 && query.length > 0) return;
            
            document.getElementById('partner-options').innerHTML = '<div class="select-loading">Buscando...</div>';
            
            try {
              const response = await fetch('/api/partners?search=' + encodeURIComponent(query));
              const result = await response.json();
              if (result.success) {
                partnersCache = result.partners;
                renderPartnerOptions(partnersCache);
              }
            } catch (error) {
              document.getElementById('partner-options').innerHTML = '<div class="select-empty">Error de búsqueda</div>';
            }
          }, 300);
        }

        // Buscar productos
        let productSearchTimeout;
        async function searchProducts(input) {
          const query = input.value;
          const container = input.closest('.product-select-container');
          const optionsContainer = container.querySelector('.product-options');
          
          clearTimeout(productSearchTimeout);
          productSearchTimeout = setTimeout(async () => {
            if (query.length < 2 && query.length > 0) return;
            
            optionsContainer.innerHTML = '<div class="select-loading">Buscando...</div>';
            
            try {
              const response = await fetch('/api/products?search=' + encodeURIComponent(query));
              const result = await response.json();
              if (result.success) {
                renderProductOptions(optionsContainer, result.products);
              }
            } catch (error) {
              optionsContainer.innerHTML = '<div class="select-empty">Error de búsqueda</div>';
            }
          }, 300);
        }

        // Cerrar dropdowns al hacer clic fuera
        document.addEventListener('click', function(e) {
          if (!e.target.closest('.select-container')) {
            document.querySelectorAll('.select-dropdown').forEach(d => d.classList.remove('show'));
          }
        });

        // Funciones para Consultas
        let filterPartnersCache = [];
        let consultasLoaded = false;

        function showConsultaTab(tab) {
          document.querySelectorAll('.consulta-tab').forEach(t => t.classList.remove('active'));
          document.querySelectorAll('.consulta-content').forEach(c => c.classList.remove('active'));
          
          event.target.classList.add('active');
          document.getElementById(tab + '-content').classList.add('active');
        }

        async function loadFilterPartners() {
          try {
            const response = await fetch('/api/partners');
            const result = await response.json();
            if (result.success) {
              filterPartnersCache = result.partners;
              renderFilterPartnerOptions(filterPartnersCache);
            }
          } catch (error) {
            console.error('Error cargando partners para filtro:', error);
          }
        }

        function renderFilterPartnerOptions(partners) {
          const container = document.getElementById('filter-partner-options');
          let html = '<div class="select-option" onclick="selectFilterPartner(null, \\'Todos los clientes\\')"><span class="select-option-name">Todos los clientes</span></div>';
          html += partners.map(p => \`
            <div class="select-option" onclick="selectFilterPartner(\${p.id}, '\${escapeHtml(p.name)}')">
              <span class="select-option-name">\${escapeHtml(p.name)}</span>
              <span class="select-option-id">ID: \${p.id}</span>
            </div>
          \`).join('');
          container.innerHTML = html;
        }

        function selectFilterPartner(id, name) {
          document.getElementById('filter-partner-id').value = id || '';
          document.getElementById('filter-partner-display').value = name;
          document.getElementById('filter-partner-dropdown').classList.remove('show');
        }

        async function searchFilterPartners(query) {
          if (query.length < 2 && query.length > 0) return;
          
          try {
            const response = await fetch('/api/partners?search=' + encodeURIComponent(query));
            const result = await response.json();
            if (result.success) {
              renderFilterPartnerOptions(result.partners);
            }
          } catch (error) {
            console.error('Error buscando partners:', error);
          }
        }

        async function loadConsultasData() {
          const partnerId = document.getElementById('filter-partner-id').value;
          
          // Cargar órdenes
          loadSaleOrders(partnerId);
          // Cargar facturas
          loadInvoices(partnerId);
        }

        async function loadSaleOrders(partnerId) {
          const tbody = document.getElementById('orders-table-body');
          tbody.innerHTML = '<tr><td colspan="6" class="no-data">Cargando...</td></tr>';
          
          try {
            let url = '/api/sale-orders';
            if (partnerId) url += '?partner_id=' + partnerId;
            
            const response = await fetch(url);
            const result = await response.json();
            
            if (result.success && result.orders.length > 0) {
              tbody.innerHTML = result.orders.map(o => \`
                <tr>
                  <td><strong>\${o.name}</strong></td>
                  <td>\${o.partner ? o.partner.name : '-'}</td>
                  <td>\${o.date ? new Date(o.date).toLocaleDateString() : '-'}</td>
                  <td>$\${o.total ? o.total.toFixed(2) : '0.00'}</td>
                  <td><span class="badge badge-\${o.state}">\${getOrderStateLabel(o.state)}</span></td>
                  <td><span class="badge badge-\${o.invoice_status}">\${getInvoiceStatusLabel(o.invoice_status)}</span></td>
                </tr>
              \`).join('');
            } else if (result.success) {
              tbody.innerHTML = '<tr><td colspan="6" class="no-data">No se encontraron órdenes de venta</td></tr>';
            } else {
              tbody.innerHTML = '<tr><td colspan="6" class="no-data">Error: ' + result.error + '</td></tr>';
            }
          } catch (error) {
            tbody.innerHTML = '<tr><td colspan="6" class="no-data">Error de conexión</td></tr>';
          }
        }

        async function loadInvoices(partnerId) {
          const tbody = document.getElementById('invoices-table-body');
          tbody.innerHTML = '<tr><td colspan="6" class="no-data">Cargando...</td></tr>';
          
          try {
            let url = '/api/invoices';
            if (partnerId) url += '?partner_id=' + partnerId;
            
            const response = await fetch(url);
            const result = await response.json();
            
            if (result.success && result.invoices.length > 0) {
              tbody.innerHTML = result.invoices.map(i => \`
                <tr>
                  <td><strong>\${i.name || 'Borrador'}</strong></td>
                  <td>\${i.partner ? i.partner.name : '-'}</td>
                  <td>\${i.date ? new Date(i.date).toLocaleDateString() : '-'}</td>
                  <td>$\${i.total ? i.total.toFixed(2) : '0.00'}</td>
                  <td><span class="badge badge-\${i.state}">\${getInvoiceStateLabel(i.state)}</span></td>
                  <td><span class="badge badge-\${i.payment_state}">\${getPaymentStateLabel(i.payment_state)}</span></td>
                </tr>
              \`).join('');
            } else if (result.success) {
              tbody.innerHTML = '<tr><td colspan="6" class="no-data">No se encontraron facturas</td></tr>';
            } else {
              tbody.innerHTML = '<tr><td colspan="6" class="no-data">Error: ' + result.error + '</td></tr>';
            }
          } catch (error) {
            tbody.innerHTML = '<tr><td colspan="6" class="no-data">Error de conexión</td></tr>';
          }
        }

        function getOrderStateLabel(state) {
          const labels = {
            'draft': 'Borrador',
            'sent': 'Enviado',
            'sale': 'Confirmado',
            'done': 'Bloqueado',
            'cancel': 'Cancelado'
          };
          return labels[state] || state;
        }

        function getInvoiceStatusLabel(status) {
          const labels = {
            'upselling': 'Oportunidad',
            'invoiced': 'Facturado',
            'to invoice': 'Por facturar',
            'no': 'Nada a facturar'
          };
          return labels[status] || status;
        }

        function getInvoiceStateLabel(state) {
          const labels = {
            'draft': 'Borrador',
            'posted': 'Publicada',
            'cancel': 'Cancelada'
          };
          return labels[state] || state;
        }

        function getPaymentStateLabel(state) {
          const labels = {
            'not_paid': 'No pagada',
            'in_payment': 'En proceso',
            'paid': 'Pagada',
            'partial': 'Parcial',
            'reversed': 'Revertida'
          };
          return labels[state] || state;
        }

        function addOrderLine() {
          const container = document.getElementById('order-lines');
          const lineHtml = \`
            <div class="order-line" data-line="\${lineCount}">
              <div class="order-line-header">
                <span style="font-weight: 500;">Producto #\${lineCount + 1}</span>
                <button type="button" class="btn-remove" onclick="removeLine(this)">Eliminar</button>
              </div>
              <div class="form-group">
                <label>Producto <span class="required">*</span></label>
                <div class="select-container product-select-container">
                  <input type="text" class="select-input product-display" placeholder="Seleccionar producto..." readonly onclick="toggleProductDropdown(this)">
                  <input type="hidden" class="product-id" required>
                  <div class="select-dropdown product-dropdown">
                    <input type="text" class="select-search" placeholder="Buscar producto..." oninput="searchProducts(this)">
                    <div class="product-options select-options">
                      <div class="select-loading">Cargando productos...</div>
                    </div>
                  </div>
                </div>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label>Cantidad <span class="required">*</span></label>
                  <input type="number" class="quantity" placeholder="Ej: 2" required min="1" value="1">
                </div>
                <div class="form-group">
                  <label>Precio Unitario</label>
                  <input type="number" class="price-unit" placeholder="Ej: 100.00" step="0.01" min="0">
                </div>
              </div>
            </div>
          \`;
          container.insertAdjacentHTML('beforeend', lineHtml);
          
          // Cargar productos en el nuevo dropdown
          const newLine = container.lastElementChild;
          const productOptions = newLine.querySelector('.product-options');
          renderProductOptions(productOptions, productsCache);
          
          lineCount++;
        }

        function removeLine(btn) {
          btn.closest('.order-line').remove();
        }

        async function submitPartner(e) {
          e.preventDefault();
          const btn = document.getElementById('partner-submit');
          const resultDiv = document.getElementById('partner-result');
          
          btn.disabled = true;
          btn.innerHTML = '<span>Creando...</span>';
          
          const data = {
            name: document.getElementById('partner-name').value,
            email: document.getElementById('partner-email').value || undefined,
            phone: document.getElementById('partner-phone').value || undefined,
            is_company: document.getElementById('partner-is-company').checked,
            street: document.getElementById('partner-street').value || undefined,
            city: document.getElementById('partner-city').value || undefined
          };

          try {
            const response = await fetch('/api/partners', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(data)
            });
            const result = await response.json();
            
            if (result.success) {
              resultDiv.className = 'result success';
              resultDiv.innerHTML = \`
                <strong>Cliente creado exitosamente!</strong>
                <pre><code>\${JSON.stringify(result, null, 2)}</code></pre>
              \`;
              document.getElementById('partner-form').reset();
              // Recargar lista de partners si estamos en ventas
              salesDataLoaded = false;
            } else {
              resultDiv.className = 'result error';
              resultDiv.innerHTML = \`
                <strong>Error al crear cliente</strong>
                <pre><code>\${JSON.stringify(result, null, 2)}</code></pre>
              \`;
            }
          } catch (error) {
            resultDiv.className = 'result error';
            resultDiv.innerHTML = \`<strong>Error de conexión:</strong> \${error.message}\`;
          }
          
          btn.disabled = false;
          btn.innerHTML = '<span>Crear Cliente</span>';
        }

        async function submitCRM(e) {
          e.preventDefault();
          const btn = document.getElementById('crm-submit');
          const resultDiv = document.getElementById('crm-result');
          
          btn.disabled = true;
          btn.innerHTML = '<span>Creando...</span>';
          
          const data = {
            name: document.getElementById('crm-name').value,
            contact_name: document.getElementById('crm-contact-name').value || undefined,
            function: document.getElementById('crm-function').value || undefined,
            email: document.getElementById('crm-email').value || undefined,
            phone: document.getElementById('crm-phone').value || undefined,
            expected_revenue: document.getElementById('crm-expected-revenue').value ? parseFloat(document.getElementById('crm-expected-revenue').value) : undefined,
            probability: document.getElementById('crm-probability').value ? parseFloat(document.getElementById('crm-probability').value) : undefined,
            date_deadline: document.getElementById('crm-deadline').value || undefined,
            description: document.getElementById('crm-description').value || undefined
          };

          try {
            const response = await fetch('/api/crm', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(data)
            });
            const result = await response.json();
            
            if (result.success) {
              resultDiv.className = 'result success';
              resultDiv.innerHTML = \`
                <strong>Oportunidad creada exitosamente!</strong>
                <pre><code>\${JSON.stringify(result, null, 2)}</code></pre>
              \`;
              document.getElementById('crm-form').reset();
            } else {
              resultDiv.className = 'result error';
              resultDiv.innerHTML = \`
                <strong>Error al crear oportunidad</strong>
                <pre><code>\${JSON.stringify(result, null, 2)}</code></pre>
              \`;
            }
          } catch (error) {
            resultDiv.className = 'result error';
            resultDiv.innerHTML = \`<strong>Error de conexión:</strong> \${error.message}\`;
          }
          
          btn.disabled = false;
          btn.innerHTML = '<span>Crear Lead</span>';
        }

        async function submitSales(e) {
          e.preventDefault();
          const btn = document.getElementById('sales-submit');
          const resultDiv = document.getElementById('sales-result');
          
          btn.disabled = true;
          btn.innerHTML = '<span>Creando...</span>';
          
          const orderLines = [];
          document.querySelectorAll('.order-line').forEach(line => {
            const productId = line.querySelector('.product-id').value;
            const quantity = line.querySelector('.quantity').value;
            const priceUnit = line.querySelector('.price-unit').value;
            
            if (productId && quantity) {
              orderLines.push({
                product_id: parseInt(productId),
                quantity: parseInt(quantity),
                price_unit: priceUnit ? parseFloat(priceUnit) : undefined
              });
            }
          });

          const data = {
            partner_id: parseInt(document.getElementById('sales-partner').value),
            order_lines: orderLines
          };

          try {
            const response = await fetch('/api/sales', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(data)
            });
            const result = await response.json();
            
            if (result.success) {
              resultDiv.className = 'result success';
              resultDiv.innerHTML = \`
                <strong>Orden de venta creada exitosamente!</strong>
                <pre><code>\${JSON.stringify(result, null, 2)}</code></pre>
              \`;
              // Reset form
              document.getElementById('sales-partner').value = '';
              document.getElementById('sales-partner-display').value = '';
              
              // Reset order lines to just one
              document.getElementById('order-lines').innerHTML = \`
                <div class="order-line" data-line="0">
                  <div class="order-line-header">
                    <span style="font-weight: 500;">Producto #1</span>
                  </div>
                  <div class="form-group">
                    <label>Producto <span class="required">*</span></label>
                    <div class="select-container product-select-container">
                      <input type="text" class="select-input product-display" placeholder="Seleccionar producto..." readonly onclick="toggleProductDropdown(this)">
                      <input type="hidden" class="product-id" required>
                      <div class="select-dropdown product-dropdown">
                        <input type="text" class="select-search" placeholder="Buscar producto..." oninput="searchProducts(this)">
                        <div class="product-options select-options">
                          <div class="select-loading">Cargando productos...</div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div class="form-row">
                    <div class="form-group">
                      <label>Cantidad <span class="required">*</span></label>
                      <input type="number" class="quantity" placeholder="Ej: 2" required min="1" value="1">
                    </div>
                    <div class="form-group">
                      <label>Precio Unitario</label>
                      <input type="number" class="price-unit" placeholder="Ej: 100.00" step="0.01" min="0">
                    </div>
                  </div>
                </div>
              \`;
              // Recargar productos en el dropdown
              const productOptions = document.querySelector('.product-options');
              renderProductOptions(productOptions, productsCache);
              lineCount = 1;
            } else {
              resultDiv.className = 'result error';
              resultDiv.innerHTML = \`
                <strong>Error al crear orden</strong>
                <pre><code>\${JSON.stringify(result, null, 2)}</code></pre>
              \`;
            }
          } catch (error) {
            resultDiv.className = 'result error';
            resultDiv.innerHTML = \`<strong>Error de conexión:</strong> \${error.message}\`;
          }
          
          btn.disabled = false;
          btn.innerHTML = '<span>Crear Orden de Venta</span>';
        }
      </script>
    </body>
    </html>
  `);
});

// Ruta de salud/health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Servidor funcionando correctamente',
    port: PORT
  });
});

// Manejo de errores
app.use((err, req, res, next) => {
  console.error('Error no manejado:', err);
  res.status(500).json({
    success: false,
    error: 'Error interno del servidor'
  });
});

// Manejo de rutas no encontradas
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Ruta no encontrada'
  });
});

/**
 * Verifica si un puerto está disponible
 * @param {number} port - Puerto a verificar
 * @returns {Promise<boolean>} true si está disponible
 */
function checkPort(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => {
      server.close();
      resolve(true);
    });
    server.listen(port);
  });
}

/**
 * Doble verificación de puerto disponible
 * @param {number} port - Puerto a verificar
 * @returns {Promise<boolean>} true si está disponible en ambas verificaciones
 */
async function doubleCheckPort(port) {
  console.log(`[1/2] Verificando puerto ${port}...`);
  const check1 = await checkPort(port);
  if (!check1) {
    console.log(`[1/2] Puerto ${port} NO disponible`);
    return false;
  }
  console.log(`[1/2] Puerto ${port} disponible`);

  // Pequeña pausa entre verificaciones
  await new Promise(resolve => setTimeout(resolve, 500));

  console.log(`[2/2] Segunda verificación del puerto ${port}...`);
  const check2 = await checkPort(port);
  if (!check2) {
    console.log(`[2/2] Puerto ${port} NO disponible`);
    return false;
  }
  console.log(`[2/2] Puerto ${port} disponible (confirmado)`);
  return true;
}

// Iniciar servidor con doble verificación de puerto
async function startServer() {
  const isPortAvailable = await doubleCheckPort(PORT);
  
  if (!isPortAvailable) {
    console.error(`Error: El puerto ${PORT} está en uso.`);
    console.error('Por favor, cambie el valor de PORT en el archivo .env');
    process.exit(1);
  }

  app.listen(PORT, () => {
    console.log(`\nServidor corriendo en el puerto ${PORT}`);
    console.log(`Endpoints disponibles:`);
    console.log(`  POST http://localhost:${PORT}/api/crm`);
    console.log(`  POST http://localhost:${PORT}/api/sales`);
    console.log(`  GET  http://localhost:${PORT}/health`);
  });
}

startServer();
