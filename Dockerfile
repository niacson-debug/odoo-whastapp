FROM node:18-alpine

WORKDIR /app

# Copiar archivos de dependencias
COPY package*.json ./

# Instalar dependencias
RUN npm install --production

# Copiar código fuente
COPY . .

# Exponer puerto (será mapeado en docker-compose)
EXPOSE 3001

# Comando para iniciar la aplicación
CMD ["node", "server.js"]
