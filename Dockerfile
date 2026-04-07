FROM node:20-alpine

# Set the working directory
WORKDIR /usr/src/app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm install --production

# Copy the server code
COPY . .

# Expose the server port
EXPOSE 3000

# Define environment variables with default values
ENV PORT=3000
ENV API_KEY=""

# Start the server
CMD ["node", "server.js"]
