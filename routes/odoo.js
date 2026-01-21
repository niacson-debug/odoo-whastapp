const express = require('express');
const router = express.Router();
const { createRecord, testConnection, getPartners, getProducts, getSaleOrders, getInvoices } = require('../config/odoo');

/**
 * GET /api/sale-orders
 * Lista órdenes de venta de Odoo
 */
router.get('/sale-orders', async (req, res) => {
  try {
    const partnerId = req.query.partner_id ? parseInt(req.query.partner_id) : null;
    const orders = await getSaleOrders(partnerId);
    res.json({
      success: true,
      orders: orders.map(o => ({
        id: o.id,
        name: o.name,
        partner: o.partner_id ? { id: o.partner_id[0], name: o.partner_id[1] } : null,
        date: o.date_order,
        total: o.amount_total,
        state: o.state,
        invoice_status: o.invoice_status
      }))
    });
  } catch (error) {
    console.error('Error al obtener órdenes de venta:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/invoices
 * Lista facturas de Odoo
 */
router.get('/invoices', async (req, res) => {
  try {
    const partnerId = req.query.partner_id ? parseInt(req.query.partner_id) : null;
    const invoices = await getInvoices(partnerId);
    res.json({
      success: true,
      invoices: invoices.map(i => ({
        id: i.id,
        name: i.name,
        partner: i.partner_id ? { id: i.partner_id[0], name: i.partner_id[1] } : null,
        date: i.invoice_date,
        total: i.amount_total,
        state: i.state,
        payment_state: i.payment_state
      }))
    });
  } catch (error) {
    console.error('Error al obtener facturas:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/partners
 * Lista partners (clientes) de Odoo
 */
router.get('/partners', async (req, res) => {
  try {
    const search = req.query.search || '';
    const partners = await getPartners(search);
    res.json({
      success: true,
      partners: partners.map(p => ({
        id: p.id,
        name: p.name,
        email: p.email || ''
      }))
    });
  } catch (error) {
    console.error('Error al obtener partners:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/partners
 * Crea un nuevo partner (cliente) en Odoo
 */
router.post('/partners', async (req, res) => {
  try {
    const { name, email, phone, is_company, street, city, country_id } = req.body;

    if (!name) {
      return res.status(400).json({
        success: false,
        error: 'El campo "name" es requerido'
      });
    }

    const partnerData = {
      name: name,
      email: email || false,
      phone: phone || false,
      is_company: is_company || false,
      street: street || false,
      city: city || false,
      customer_rank: 1
    };

    if (country_id) {
      partnerData.country_id = country_id;
    }

    const partnerId = await createRecord('res.partner', partnerData);

    res.json({
      success: true,
      partner_id: partnerId
    });
  } catch (error) {
    console.error('Error al crear partner:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/products
 * Lista productos de Odoo
 */
router.get('/products', async (req, res) => {
  try {
    const search = req.query.search || '';
    const products = await getProducts(search);
    res.json({
      success: true,
      products: products.map(p => ({
        id: p.id,
        name: p.name,
        code: p.default_code || '',
        price: p.list_price || 0
      }))
    });
  } catch (error) {
    console.error('Error al obtener productos:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/test-connection
 * Prueba la conexión con Odoo
 */
router.post('/test-connection', async (req, res) => {
  try {
    const result = await testConnection();
    if (result.success) {
      res.json({
        success: true,
        message: 'Conexión exitosa con Odoo',
        uid: result.uid
      });
    } else {
      res.status(400).json({
        success: false,
        error: result.error
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/crm
 * Crea una oportunidad en el módulo CRM de Odoo
 */
router.post('/crm', async (req, res) => {
  try {
    const { 
      name, 
      contact_name,
      function: contactFunction,
      email, 
      phone, 
      partner_id,
      expected_revenue,
      probability,
      date_deadline,
      description
    } = req.body;

    // Validar campos requeridos
    if (!name) {
      return res.status(400).json({
        success: false,
        error: 'El campo "name" es requerido'
      });
    }

    // Preparar datos para Odoo
    const leadData = {
      name: name,
      type: 'opportunity', // Crear como oportunidad
      email_from: email || false,
      phone: phone || false,
      contact_name: contact_name || false,
      function: contactFunction || false,
      expected_revenue: expected_revenue || 0,
      probability: probability || 10,
      date_deadline: date_deadline || false,
      description: description || false
    };

    // Agregar partner_id si se proporciona
    if (partner_id) {
      leadData.partner_id = partner_id;
    }

    // Crear la oportunidad en Odoo
    const opportunityId = await createRecord('crm.lead', leadData);

    res.json({
      success: true,
      opportunity_id: opportunityId
    });
  } catch (error) {
    console.error('Error al crear oportunidad en CRM:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Error al crear oportunidad en CRM'
    });
  }
});

/**
 * POST /api/sales
 * Crea una orden de venta en el módulo Ventas de Odoo
 */
router.post('/sales', async (req, res) => {
  try {
    const { partner_id, order_lines } = req.body;

    // Validar campos requeridos
    if (!partner_id) {
      return res.status(400).json({
        success: false,
        error: 'El campo "partner_id" es requerido'
      });
    }

    if (!order_lines || !Array.isArray(order_lines) || order_lines.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'El campo "order_lines" es requerido y debe ser un array con al menos un elemento'
      });
    }

    // Preparar líneas de pedido para Odoo
    const orderLineData = order_lines.map(line => {
      if (!line.product_id || !line.quantity) {
        throw new Error('Cada línea de pedido debe tener "product_id" y "quantity"');
      }
      return [0, 0, {
        product_id: line.product_id,
        product_uom_qty: line.quantity,
        price_unit: line.price_unit || 0
      }];
    });

    // Preparar datos para Odoo
    const orderData = {
      partner_id: partner_id,
      order_line: orderLineData
    };

    // Crear la orden de venta en Odoo
    const orderId = await createRecord('sale.order', orderData);

    res.json({
      success: true,
      order_id: orderId
    });
  } catch (error) {
    console.error('Error al crear orden de venta:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Error al crear orden de venta'
    });
  }
});

module.exports = router;
