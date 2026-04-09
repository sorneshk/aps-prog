const express = require('express');
const router = express.Router();
const challengeController = require('../controllers/challengeController');
const judgeController = require('../controllers/judgeController');

// Challenge API: fetch today's active live question
router.get('/live-question', challengeController.getLiveQuestion);
router.post('/submit-challenge', challengeController.submitChallenge);

// Admin API
router.put('/admin/toggle-live', challengeController.toggleLive);
router.post('/admin/override', challengeController.adminOverride);
router.post('/admin/generate-today', challengeController.generateToday); // Force cron logic
router.post('/admin/create-question', challengeController.createQuestion);

// Judge0 API proxy (CODE)
router.post('/judge/run', judgeController.runCode);
router.post('/judge/evaluate', judgeController.evaluateCode);

// Supabase SQL evaluation (SQL questions — bypasses Judge0)
router.post('/judge/sql-evaluate', judgeController.evaluateSql);

module.exports = router;
