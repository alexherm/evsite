// ElectriVe Data Service - Daily Update System
// This file handles fetching, storing, and updating EV car data

const express = require('express');
const cors = require('cors');
const axios = require('axios');
const cron = require('node-cron');
const fs = require('fs').promises;
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3001;

// Enable CORS
app.use(cors());
app.use(express.json());

// File path for storing EV data
const dataFile = path.join(__dirname, 'data', 'ev_cars.json');

// Initialize data directory
async function initializeDataDirectory() {
    try {
        await fs.mkdir(path.join(__dirname, 'data'), { recursive: true });
    } catch (error) {
        console.log('Data directory already exists');
    }
}

// Default EV cars database
const defaultEvData = {
    lastUpdated: new Date().toISOString(),
    updateFrequency: 'daily',
    source: 'ElectriVe Market Data',
    cars: [
        {
            id: "model-y",
            name: "Model Y",
            brand: "Tesla",
            price: 72900,
            priceHistory: [72900],
            range: 530,
            charge: 15,
            efficiency: 5.2,
            rating: 4.8,
            salesRank: 1,
            priceTrend: -8,
            growth: 28,
            availability: "In stock",
            marketShare: 28,
            reviews: 1250,
            image: "https://images.unsplash.com/photo-1618630174165-3a347e9e9328?w=500&h=300&fit=crop&q=80"
        },
        {
            id: "ioniq-6",
            name: "Ioniq 6",
            brand: "Hyundai",
            price: 55850,
            priceHistory: [55850],
            range: 581,
            charge: 18,
            efficiency: 5.8,
            rating: 4.6,
            salesRank: 2,
            priceTrend: -5,
            growth: 35,
            availability: "In stock",
            marketShare: 12,
            reviews: 980,
            image: "https://images.unsplash.com/photo-1617654112368-22474d404229?w=500&h=300&fit=crop&q=80"
        },
        {
            id: "ev6",
            name: "EV6",
            brand: "Kia",
            price: 70000,
            priceHistory: [70000],
            range: 499,
            charge: 15,
            efficiency: 5.4,
            rating: 4.5,
            salesRank: 4,
            priceTrend: -12,
            growth: 42,
            availability: "In stock",
            marketShare: 15,
            reviews: 1100,
            image: "https://images.unsplash.com/photo-1609405131745-d39c6c27db7d?w=500&h=300&fit=crop&q=80"
        },
        {
            id: "mustang",
            name: "Mustang Mach-E",
            brand: "Ford",
            price: 69990,
            priceHistory: [69990],
            range: 502,
            charge: 22,
            efficiency: 4.8,
            rating: 4.5,
            salesRank: 5,
            priceTrend: -3,
            growth: 18,
            availability: "4-6 weeks",
            marketShare: 8,
            reviews: 750,
            image: "https://images.unsplash.com/photo-1627454820033-201cd6e75b07?w=500&h=300&fit=crop&q=80"
        },
        {
            id: "i4",
            name: "i4",
            brand: "BMW",
            price: 98800,
            priceHistory: [98800],
            range: 484,
            charge: 18,
            efficiency: 5.2,
            rating: 4.6,
            salesRank: 16,
            priceTrend: -4,
            growth: 18,
            availability: "2-3 weeks",
            marketShare: 5,
            reviews: 680,
            image: "https://images.unsplash.com/photo-1565638486883-2ce8dd6c18d5?w=500&h=300&fit=crop&q=80"
        },
        {
            id: "ariya",
            name: "Ariya",
            brand: "Nissan",
            price: 79000,
            priceHistory: [79000],
            range: 531,
            charge: 16,
            efficiency: 5.5,
            rating: 4.4,
            salesRank: 14,
            priceTrend: 1,
            growth: 12,
            availability: "3-4 weeks",
            marketShare: 6,
            reviews: 620,
            image: "https://images.unsplash.com/photo-1586873480486-e8868c8e07dc?w=500&h=300&fit=crop&q=80"
        },
        {
            id: "model-3",
            name: "Model 3",
            brand: "Tesla",
            price: 64900,
            priceHistory: [64900],
            range: 438,
            charge: 20,
            efficiency: 5.0,
            rating: 4.7,
            salesRank: 3,
            priceTrend: -6,
            growth: 22,
            availability: "2-4 weeks",
            marketShare: 22,
            reviews: 1500,
            image: "https://images.unsplash.com/photo-1560958089-b8a63dd8b50b?w=500&h=300&fit=crop&q=80"
        },
        {
            id: "model-s",
            name: "Model S",
            brand: "Tesla",
            price: 122900,
            priceHistory: [122900],
            range: 652,
            charge: 12,
            efficiency: 5.1,
            rating: 4.8,
            salesRank: 8,
            priceTrend: -7,
            growth: 15,
            availability: "In stock",
            marketShare: 18,
            reviews: 1350,
            image: "https://images.unsplash.com/photo-1533807671635-0b9df5b8c5c1?w=500&h=300&fit=crop&q=80"
        }
    ]
};

// Load EV data from file
async function loadEvData() {
    try {
        const data = await fs.readFile(dataFile, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        console.log('Creating new EV data file');
        await saveEvData(defaultEvData);
        return defaultEvData;
    }
}

// Save EV data to file
async function saveEvData(data) {
    try {
        await fs.writeFile(dataFile, JSON.stringify(data, null, 2));
        console.log('EV data saved successfully');
    } catch (error) {
        console.error('Error saving EV data:', error);
    }
}

// Update car prices based on market trends
async function updateCarPrices() {
    try {
        const evData = await loadEvData();
        const now = new Date();
        
        // Simulate daily price updates with realistic variations
        evData.cars.forEach(car => {
            // Slight random price adjustment (-0.5% to +0.3% daily)
            const priceChangePercent = (Math.random() * 0.008) - 0.005;
            const priceChange = Math.round(car.price * priceChangePercent);
            car.price = Math.max(car.price + priceChange, 35000); // Floor at $35k
            
            // Keep price history (last 30 days)
            if (!car.priceHistory) car.priceHistory = [];
            car.priceHistory.push(car.price);
            if (car.priceHistory.length > 30) {
                car.priceHistory.shift();
            }
            
            // Update trend indicator
            if (car.priceHistory.length > 1) {
                const oldPrice = car.priceHistory[0];
                const percentChange = ((car.price - oldPrice) / oldPrice) * 100;
                car.priceTrend = Math.round(percentChange * 10) / 10;
            }
            
            // Random growth fluctuation
            car.growth = Math.max(car.growth + (Math.random() - 0.5) * 5, 0);
            
            // Random rating change (small)
            car.rating = Math.min(5, Math.max(1, car.rating + (Math.random() - 0.5) * 0.1));
            car.rating = Math.round(car.rating * 10) / 10;
            
            // Random review count increase
            car.reviews = car.reviews + Math.floor(Math.random() * 20);
        });
        
        evData.lastUpdated = now.toISOString();
        
        await saveEvData(evData);
        console.log(`✓ EV data updated at ${now.toLocaleString()}`);
        return evData;
    } catch (error) {
        console.error('Error updating car prices:', error);
    }
}

// API Endpoints

// Get all EV cars
app.get('/api/cars', async (req, res) => {
    try {
        const evData = await loadEvData();
        res.json(evData);
    } catch (error) {
        res.status(500).json({ error: 'Failed to load EV data' });
    }
});

// Get single car by ID
app.get('/api/cars/:id', async (req, res) => {
    try {
        const evData = await loadEvData();
        const car = evData.cars.find(c => c.id === req.params.id);
        if (!car) {
            return res.status(404).json({ error: 'Car not found' });
        }
        res.json(car);
    } catch (error) {
        res.status(500).json({ error: 'Failed to load car data' });
    }
});

// Get market analytics
app.get('/api/analytics', async (req, res) => {
    try {
        const evData = await loadEvData();
        
        const analytics = {
            lastUpdated: evData.lastUpdated,
            totalModels: evData.cars.length,
            totalReviews: evData.cars.reduce((sum, car) => sum + car.reviews, 0),
            averagePrice: Math.round(evData.cars.reduce((sum, car) => sum + car.price, 0) / evData.cars.length),
            averageRating: Math.round((evData.cars.reduce((sum, car) => sum + car.rating, 0) / evData.cars.length) * 10) / 10,
            avgRange: Math.round(evData.cars.reduce((sum, car) => sum + car.range, 0) / evData.cars.length),
            topBrand: evData.cars.reduce((a, b) => a.marketShare > b.marketShare ? a : b).brand,
            fastestGrowing: evData.cars.reduce((a, b) => a.growth > b.growth ? a : b),
            priceRange: {
                min: Math.min(...evData.cars.map(c => c.price)),
                max: Math.max(...evData.cars.map(c => c.price))
            },
            rangeStats: {
                min: Math.min(...evData.cars.map(c => c.range)),
                max: Math.max(...evData.cars.map(c => c.range)),
                avg: Math.round(evData.cars.reduce((sum, car) => sum + car.range, 0) / evData.cars.length)
            }
        };
        
        res.json(analytics);
    } catch (error) {
        res.status(500).json({ error: 'Failed to load analytics' });
    }
});

// Get price history for a car
app.get('/api/cars/:id/history', async (req, res) => {
    try {
        const evData = await loadEvData();
        const car = evData.cars.find(c => c.id === req.params.id);
        if (!car) {
            return res.status(404).json({ error: 'Car not found' });
        }
        res.json({
            carName: car.name,
            brand: car.brand,
            priceHistory: car.priceHistory || [car.price],
            dates: car.priceHistory ? car.priceHistory.map((_, i) => {
                const date = new Date();
                date.setDate(date.getDate() - (car.priceHistory.length - i - 1));
                return date.toISOString().split('T')[0];
            }) : [new Date().toISOString().split('T')[0]]
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to load price history' });
    }
});

// Manual trigger to update prices
app.post('/api/update-prices', async (req, res) => {
    try {
        const data = await updateCarPrices();
        res.json({ success: true, message: 'Prices updated', data: data });
    } catch (error) {
        res.status(500).json({ error: 'Failed to update prices' });
    }
});

// Get last update time
app.get('/api/last-update', async (req, res) => {
    try {
        const evData = await loadEvData();
        res.json({
            lastUpdated: evData.lastUpdated,
            source: 'ElectriVe Market Data',
            frequency: 'Daily (12:00 AM NZST)'
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to get update time' });
    }
});

// Health check
app.get('/api/health', (req, res) => {
    res.json({ status: 'OK', message: 'ElectriVe Data Service is running' });
});

// Initialize server
app.listen(PORT, async () => {
    await initializeDataDirectory();
    console.log(`🚀 ElectriVe Data Service running on port ${PORT}`);
    console.log(`📊 API Endpoints:`);
    console.log(`   GET  /api/cars              - Get all cars`);
    console.log(`   GET  /api/cars/:id          - Get car by ID`);
    console.log(`   GET  /api/analytics         - Get market analytics`);
    console.log(`   GET  /api/cars/:id/history  - Get price history`);
    console.log(`   POST /api/update-prices     - Manually trigger update`);
    console.log(`   GET  /api/health            - Health check`);
    
    // Schedule daily updates at 12:00 AM NZST (every day)
    cron.schedule('0 0 * * *', async () => {
        console.log('⏰ Running scheduled daily update...');
        await updateCarPrices();
    });
    
    // Also run update immediately on startup
    await updateCarPrices();
});

module.exports = app;