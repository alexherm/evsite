# ElectriVe Deployment Guide

## 🚀 Quick Start (5 minutes)

### Local Development
```bash
# 1. Install dependencies
npm install

# 2. Start the server
npm start

# 3. Test the API
curl http://localhost:3001/api/health

# 4. Access live data
Open your browser and navigate to the frontend with API URL set to:
http://localhost:3001/api
```

---

## ☁️ Deploy to Heroku (Free Tier Available)

### Prerequisites
- Heroku account (free)
- Heroku CLI installed

### Deployment Steps

```bash
# 1. Login to Heroku
heroku login

# 2. Create app
heroku create electrive-api

# 3. Create Procfile
echo "web: node electrive_api_server.js" > Procfile

# 4. Deploy
git push heroku main

# 5. View logs
heroku logs --tail

# 6. Get your live API URL
heroku open
# Your API is now at: https://electrive-api.herokuapp.com/api
```

**Update frontend API URL:**
```javascript
const API_URL = 'https://electrive-api.herokuapp.com/api';
```

---

## 🌐 Deploy to DigitalOcean (Recommended)

### Prerequisites
- DigitalOcean account ($5/month)
- GitHub repo with your code

### Via App Platform (Easiest)

1. Go to DigitalOcean App Platform
2. Connect GitHub account
3. Select your ElectriVe repo
4. Choose Node.js runtime
5. Set start command: `node electrive_api_server.js`
6. Click "Deploy"

**Your API URL:** `https://your-app.ondigitalocean.app/api`

### Via Droplet (Full Control)

```bash
# SSH into your droplet
ssh root@your-droplet-ip

# Install Node.js
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Clone your repo
git clone https://github.com/yourusername/electrive.git
cd electrive

# Install dependencies
npm install

# Start with PM2 (persistent)
npm install -g pm2
pm2 start electrive_api_server.js --name "electrive"
pm2 save
pm2 startup

# Setup Nginx reverse proxy
sudo apt-get install nginx
sudo nano /etc/nginx/sites-available/default
# Add: proxy_pass http://localhost:3001;
sudo systemctl restart nginx
```

---

## 🐳 Deploy with Docker

### Create Dockerfile

```dockerfile
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

EXPOSE 3001

CMD ["npm", "start"]
```

### Build and Run

```bash
# Build image
docker build -t electrive-api .

# Run container
docker run -p 3001:3001 -e PORT=3001 electrive-api

# Or use docker-compose
docker-compose up
```

---

## ⚙️ Deploy to AWS (EC2 + RDS Optional)

### Using Elastic Beanstalk (Easiest)

```bash
# 1. Install AWS CLI
pip install awsebcli --upgrade --user

# 2. Initialize Elastic Beanstalk
eb init -p "Node.js 18" electrive-api

# 3. Create environment
eb create electrive-api-env

# 4. Deploy
eb deploy

# 5. View live app
eb open
```

### Using EC2 Instance

```bash
# On EC2 Ubuntu instance
sudo apt-get update
sudo apt-get install nodejs npm

# Install PM2
sudo npm install -g pm2

# Clone, install, and run
git clone your-repo
cd electrive
npm install
pm2 start electrive_api_server.js

# Setup auto-restart
pm2 startup
pm2 save
```

---

## 🔄 Automated Updates & Monitoring

### Option 1: GitHub Actions (Automated Deployments)

Create `.github/workflows/deploy.yml`:

```yaml
name: Deploy to Production

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - name: Deploy to Heroku
        uses: akhileshns/heroku-deploy@v3.13.15
        with:
          heroku_api_key: ${{secrets.HEROKU_API_KEY}}
          heroku_app_name: "electrive-api"
          heroku_email: ${{secrets.HEROKU_EMAIL}}
```

### Option 2: Uptime Monitoring

Add to your server:

```bash
# Install Healthchecks.io integration
curl https://hc-ping.com/your-unique-id

# Add to cron job in electrive_api_server.js
after updateCarPrices():
  axios.get('https://hc-ping.com/your-unique-id');
```

---

## 🌍 Environment Variables

### Create `.env` file:

```env
NODE_ENV=production
PORT=3001
API_URL=https://your-domain.com/api
CORS_ORIGIN=https://your-frontend-domain.com
LOG_LEVEL=info
UPDATE_SCHEDULE=0 0 * * *
```

### Use in code:

```javascript
const PORT = process.env.PORT || 3001;
const NODE_ENV = process.env.NODE_ENV || 'development';
```

---

## 🔒 Securing Your API

### Add Authentication (JWT)

```bash
npm install jsonwebtoken
```

```javascript
const jwt = require('jsonwebtoken');

app.post('/api/auth/login', (req, res) => {
  const token = jwt.sign({ user: 'electrive' }, 'secret_key');
  res.json({ token });
});

const verifyToken = (req, res, next) => {
  const token = req.headers['authorization'];
  if (!token) return res.sendStatus(403);
  
  jwt.verify(token.split(' ')[1], 'secret_key', (err) => {
    if (err) return res.sendStatus(403);
    next();
  });
};

app.get('/api/cars', verifyToken, (req, res) => {
  // Protected route
});
```

### Enable HTTPS

```bash
# Use Let's Encrypt (free)
sudo apt-get install certbot python3-certbot-nginx
sudo certbot certonly --nginx -d yourdomain.com
```

---

## 📊 Performance Monitoring

### Install Monitoring Tools

```bash
npm install pm2-plus
pm2 install pm2-auto-pull
```

### Monitor Dashboard

```bash
pm2 web  # Access http://localhost:9615
```

---

## 🆘 Troubleshooting Deployment

### Issue: "Cannot find module"
```bash
npm install
npm ci  # Clean install
```

### Issue: Port already in use
```bash
lsof -i :3001
kill -9 <PID>
```

### Issue: API not responding
```bash
# Check logs
pm2 logs

# Restart
pm2 restart all

# Check status
pm2 status
```

### Issue: Data not persisting
```bash
# Check file permissions
ls -la data/
chmod 755 data/
chmod 644 data/ev_cars.json
```

---

## 🎯 Production Checklist

- [ ] Use environment variables for all secrets
- [ ] Enable HTTPS with SSL certificate
- [ ] Setup monitoring and alerts
- [ ] Configure backup of `data/` directory
- [ ] Setup auto-restart with PM2 or systemd
- [ ] Enable CORS only for your frontend domain
- [ ] Add rate limiting for API endpoints
- [ ] Setup database (MongoDB) for scaling
- [ ] Configure CDN for image delivery
- [ ] Enable request logging
- [ ] Setup error tracking (Sentry)
- [ ] Test all API endpoints before going live
- [ ] Document API changes
- [ ] Setup staging environment for testing

---

## 📞 Getting Help

### Health Check
```bash
curl https://your-api-domain.com/api/health
```

### View Logs
```bash
# Heroku
heroku logs --tail

# DigitalOcean/AWS
pm2 logs

# Docker
docker logs <container-id>
```

### Test Endpoint
```bash
curl https://your-api-domain.com/api/cars
```

---

**Happy Deploying! Your ElectriVe API will be live in minutes! 🚀⚡**