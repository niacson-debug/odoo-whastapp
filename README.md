# Odoo API Web App

Aplicación web con Node.js y Express que expone una API REST para insertar registros en los módulos CRM y Ventas de Odoo.sh utilizando la API XML-RPC de Odoo.

## Instalación con Docker (Recomendado)

1. Construir y ejecutar con docker-compose:
```bash
docker-compose up -d --build
```

El servidor estará disponible en `http://localhost:3001`

Para ver los logs:
```bash
docker-compose logs -f
```

Para detener:
```bash
docker-compose down
```

## Instalación Manual

1. Instalar dependencias:
```bash
npm install
```

2. Configurar variables de entorno:
```bash
cp .env.example .env
```

Editar el archivo `.env` con tus credenciales de Odoo.sh:
```
ODOO_URL=https://tu-instancia.odoo.sh
ODOO_DB=tu_base_de_datos
ODOO_USERNAME=tu_usuario
ODOO_PASSWORD=tu_contraseña
PORT=3001
```

3. Iniciar el servidor:
```bash
npm start
```

El servidor estará disponible en `http://localhost:3001`

## Endpoints

### POST /api/crm
Crea un lead en el módulo CRM de Odoo.

**Request:**
```json
{
  "name": "Nuevo Lead",
  "email": "cliente@example.com",
  "phone": "+1234567890",
  "partner_id": 1
}
```

**Response:**
```json
{
  "success": true,
  "lead_id": 123
}
```

### POST /api/sales
Crea una orden de venta en el módulo Ventas de Odoo.

**Request:**
```json
{
  "partner_id": 1,
  "order_lines": [
    {
      "product_id": 1,
      "quantity": 2,
      "price_unit": 100.0
    }
  ]
}
```

**Response:**
```json
{
  "success": true,
  "order_id": 456
}
```

### GET /health
Verifica el estado del servidor.

**Response:**
```json
{
  "status": "ok",
  "message": "Servidor funcionando correctamente"
}
```

## Estructura del Proyecto

```
odoo-api-webapp/
├── package.json          # Dependencias
├── .env                  # Variables de entorno (no versionado)
├── .gitignore
├── server.js             # Servidor Express principal
├── config/
│   └── odoo.js          # Configuración y cliente Odoo
└── routes/
    └── odoo.js          # Endpoints API para CRM y Ventas
```
