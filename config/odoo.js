const xmlrpc = require('xmlrpc');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

// Archivo de configuración (en carpeta persistente)
const DATA_DIR = path.join(__dirname, '..', 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'odoo-config.json');

// Crear directorio de datos si no existe
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Cache de conexión
let cachedConfig = null;
let cachedClient = null;
let cachedObjectClient = null;
let uid = null;

/**
 * Obtiene la configuración actual de Odoo
 */
function getConfig() {
  // Intentar cargar desde archivo
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const savedConfig = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
      return savedConfig;
    }
  } catch (error) {
    console.log('Error leyendo configuración:', error.message);
  }
  
  // Fallback a variables de entorno
  return {
    url: process.env.ODOO_URL || '',
    db: process.env.ODOO_DB || '',
    username: process.env.ODOO_USERNAME || '',
    password: process.env.ODOO_PASSWORD || ''
  };
}

/**
 * Crea los clientes XML-RPC basados en la configuración actual
 */
function createClients(config) {
  if (!config.url) {
    throw new Error('URL de Odoo no configurada');
  }

  // Limpiar URL (quitar trailing slash)
  let baseUrl = config.url.replace(/\/+$/, '');
  
  const odooUrl = new URL(baseUrl);
  const isSecure = odooUrl.protocol === 'https:';

  // Para HTTPS, usar URL completa
  const commonUrl = baseUrl + '/xmlrpc/2/common';
  const objectUrl = baseUrl + '/xmlrpc/2/object';

  if (isSecure) {
    // Cliente seguro con URL completa
    const clientOptions = {
      url: commonUrl,
      rejectUnauthorized: false
    };

    const objectClientOptions = {
      url: objectUrl,
      rejectUnauthorized: false
    };

    return {
      client: xmlrpc.createSecureClient(clientOptions),
      objectClient: xmlrpc.createSecureClient(objectClientOptions)
    };
  } else {
    // Cliente HTTP normal
    const host = odooUrl.hostname;
    const port = odooUrl.port || 80;

    return {
      client: xmlrpc.createClient({ host, port: parseInt(port), path: '/xmlrpc/2/common' }),
      objectClient: xmlrpc.createClient({ host, port: parseInt(port), path: '/xmlrpc/2/object' })
    };
  }
}

/**
 * Obtiene los clientes, recreándolos si la configuración cambió
 */
function getClients() {
  const config = getConfig();
  const configStr = JSON.stringify(config);
  
  // Si la configuración cambió, recrear clientes
  if (configStr !== JSON.stringify(cachedConfig)) {
    cachedConfig = config;
    const clients = createClients(config);
    cachedClient = clients.client;
    cachedObjectClient = clients.objectClient;
    uid = null; // Resetear autenticación
  }
  
  return {
    client: cachedClient,
    objectClient: cachedObjectClient,
    config: cachedConfig
  };
}

/**
 * Autentica el usuario en Odoo
 * @returns {Promise<number>} User ID
 */
async function authenticate() {
  const { client, config } = getClients();
  
  if (!config.db || !config.username || !config.password) {
    throw new Error('Credenciales de Odoo no configuradas. Ve a Configuración para ingresarlas.');
  }
  
  return new Promise((resolve, reject) => {
    client.methodCall('authenticate', [config.db, config.username, config.password, {}], (error, value) => {
      if (error) {
        reject(new Error(`Error de autenticación: ${error.message}`));
      } else if (!value) {
        reject(new Error('Credenciales de Odoo inválidas'));
      } else {
        uid = value;
        resolve(value);
      }
    });
  });
}

/**
 * Crea un registro en Odoo
 * @param {string} model - Nombre del modelo (ej: 'crm.lead', 'sale.order')
 * @param {Object} data - Datos del registro a crear
 * @returns {Promise<number>} ID del registro creado
 */
async function createRecord(model, data) {
  const { objectClient, config } = getClients();
  
  // Autenticar si no hay UID
  if (!uid) {
    await authenticate();
  }

  return new Promise((resolve, reject) => {
    objectClient.methodCall('execute_kw', [
      config.db,
      uid,
      config.password,
      model,
      'create',
      [data]
    ], (error, value) => {
      if (error) {
        // Si hay error de autenticación, reintentar
        if (error.message && error.message.includes('Access Denied')) {
          uid = null;
          reject(new Error('Sesión expirada. Por favor, intente de nuevo.'));
        } else {
          reject(new Error(`Error al crear registro en ${model}: ${error.message}`));
        }
      } else {
        resolve(value);
      }
    });
  });
}

/**
 * Prueba la conexión con Odoo
 * @returns {Promise<Object>} Resultado de la prueba
 */
async function testConnection() {
  try {
    const { client, config } = getClients();
    
    if (!config.url || !config.db || !config.username || !config.password) {
      return { success: false, error: 'Configuración incompleta' };
    }
    
    return new Promise((resolve) => {
      client.methodCall('authenticate', [config.db, config.username, config.password, {}], (error, value) => {
        if (error) {
          resolve({ success: false, error: error.message });
        } else if (!value) {
          resolve({ success: false, error: 'Credenciales inválidas' });
        } else {
          uid = value;
          resolve({ success: true, uid: value });
        }
      });
    });
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Busca registros en Odoo
 * @param {string} model - Nombre del modelo
 * @param {Array} domain - Filtros de búsqueda
 * @param {Array} fields - Campos a retornar
 * @param {number} limit - Límite de registros
 * @returns {Promise<Array>} Lista de registros
 */
async function searchRead(model, domain = [], fields = [], limit = 100) {
  const { objectClient, config } = getClients();
  
  // Autenticar si no hay UID
  if (!uid) {
    await authenticate();
  }

  return new Promise((resolve, reject) => {
    objectClient.methodCall('execute_kw', [
      config.db,
      uid,
      config.password,
      model,
      'search_read',
      [domain],
      { fields: fields, limit: limit }
    ], (error, value) => {
      if (error) {
        if (error.message && error.message.includes('Access Denied')) {
          uid = null;
          reject(new Error('Sesión expirada. Por favor, intente de nuevo.'));
        } else {
          reject(new Error(`Error al buscar en ${model}: ${error.message}`));
        }
      } else {
        resolve(value);
      }
    });
  });
}

/**
 * Obtiene lista de partners (clientes)
 * @param {string} search - Texto de búsqueda opcional
 * @returns {Promise<Array>} Lista de partners
 */
async function getPartners(search = '') {
  let domain = [['customer_rank', '>', 0]];
  if (search) {
    domain = ['&', ['customer_rank', '>', 0], '|', ['name', 'ilike', search], ['email', 'ilike', search]];
  }
  
  try {
    const partners = await searchRead('res.partner', domain, ['id', 'name', 'email'], 50);
    return partners;
  } catch (error) {
    // Si falla con customer_rank, intentar sin filtro
    let fallbackDomain = [];
    if (search) {
      fallbackDomain = ['|', ['name', 'ilike', search], ['email', 'ilike', search]];
    }
    return await searchRead('res.partner', fallbackDomain, ['id', 'name', 'email'], 50);
  }
}

/**
 * Obtiene lista de productos
 * @param {string} search - Texto de búsqueda opcional
 * @returns {Promise<Array>} Lista de productos
 */
async function getProducts(search = '') {
  let domain = [['sale_ok', '=', true]];
  if (search) {
    domain = ['&', ['sale_ok', '=', true], '|', ['name', 'ilike', search], ['default_code', 'ilike', search]];
  }
  
  const products = await searchRead('product.product', domain, ['id', 'name', 'default_code', 'list_price'], 50);
  return products;
}

/**
 * Obtiene lista de órdenes de venta
 * @param {number} partnerId - ID del partner para filtrar (opcional)
 * @returns {Promise<Array>} Lista de órdenes
 */
async function getSaleOrders(partnerId = null) {
  let domain = [];
  if (partnerId) {
    domain = [['partner_id', '=', partnerId]];
  }
  
  const orders = await searchRead('sale.order', domain, [
    'id', 'name', 'partner_id', 'date_order', 'amount_total', 'state', 'invoice_status'
  ], 100);
  return orders;
}

/**
 * Obtiene lista de facturas
 * @param {number} partnerId - ID del partner para filtrar (opcional)
 * @returns {Promise<Array>} Lista de facturas
 */
async function getInvoices(partnerId = null) {
  let domain = [['move_type', 'in', ['out_invoice', 'out_refund']]];
  if (partnerId) {
    domain = ['&', ['move_type', 'in', ['out_invoice', 'out_refund']], ['partner_id', '=', partnerId]];
  }
  
  const invoices = await searchRead('account.move', domain, [
    'id', 'name', 'partner_id', 'invoice_date', 'amount_total', 'state', 'payment_state'
  ], 100);
  return invoices;
}

module.exports = {
  authenticate,
  createRecord,
  testConnection,
  getConfig,
  searchRead,
  getPartners,
  getProducts,
  getSaleOrders,
  getInvoices
};
