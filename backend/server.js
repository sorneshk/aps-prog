const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');

dotenv.config();

const app = express();
const port = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Routes
const apiRoutes = require('./src/routes/api');
app.use('/api', apiRoutes);

// Scheduler disabled for manual system
// require('./src/scheduler');

// Basic Health Check Route
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', time: new Date() });
});

app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});
