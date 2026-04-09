const axios = require('axios');
const supabase = require('../config/supabase');

const runCode = async (req, res) => {
  try {
    const { source_code, language_id, standard_input } = req.body;

    const judge0Url = process.env.JUDGE0_URL || 'https://judge0-ce.p.rapidapi.com';
    const apiKey = process.env.JUDGE0_API_KEY;

    if (!apiKey) {
      return res.status(500).json({ error: 'Judge0 API Key not configured.' });
    }

    const options = {
      method: 'POST',
      url: `${judge0Url}/submissions`,
      params: { base64_encoded: 'false', fields: '*' },
      headers: {
        'content-type': 'application/json',
        'Content-Type': 'application/json',
        'X-RapidAPI-Key': apiKey,
        'X-RapidAPI-Host': new URL(judge0Url).host
      },
      data: {
        language_id: language_id,
        source_code: source_code,
        stdin: standard_input,
      }
    };

    const response = await axios.request(options);
    const token = response.data.token;

    // Polling for the result with safety timeout
    let result;
    let attempts = 0;
    const maxAttempts = 10;
    
    while ((!result || result.status.id <= 2) && attempts < maxAttempts) {
      // status 1 = In Queue, 2 = Processing
      await new Promise(resolve => setTimeout(resolve, 1500));
      const getOptions = {
        method: 'GET',
        url: `${judge0Url}/submissions/${token}`,
        params: { base64_encoded: 'false', fields: '*' },
        headers: {
          'X-RapidAPI-Key': apiKey,
          'X-RapidAPI-Host': new URL(judge0Url).host
        }
      };
      
      const getResponse = await axios.request(getOptions);
      result = getResponse.data;
      attempts++;
    }

    if (attempts >= maxAttempts) {
      return res.status(504).json({ error: 'Judging timed out. Please try again.' });
    }

    res.status(200).json(result);
  } catch (error) {
    console.error("Judge0 Error:", error.response?.data || error.message);
    const status = error.response?.status || 500;
    const msg = error.response?.data?.message || error.message || 'Error connecting to Judge0 API';
    res.status(status).json({ error: msg });
  }
};

const evaluateCode = async (req, res) => {
  try {
    const { source_code, language_id, test_cases } = req.body;
    const judge0Url = process.env.JUDGE0_URL || 'https://judge0-ce.p.rapidapi.com';
    const apiKey = process.env.JUDGE0_API_KEY;

    if (!apiKey) {
      return res.status(500).json({ error: 'Judge0 API Key not configured.' });
    }

    // Step 1: Submit Batch
    const submissions = test_cases.map(tc => ({
      language_id,
      source_code,
      stdin: tc.input,
      expected_output: tc.output
    }));

    const response = await axios.post(`${judge0Url}/submissions/batch`, { submissions }, {
      params: { base64_encoded: 'false', fields: '*' },
      headers: {
        'content-type': 'application/json',
        'X-RapidAPI-Key': apiKey,
        'X-RapidAPI-Host': new URL(judge0Url).host
      }
    });

    const tokens = response.data.map(s => s.token).join(',');

    // Step 2: Poll for batch results
    let finalResults;
    let attempts = 0;
    const maxAttempts = 10;

    while (attempts < maxAttempts) {
      await new Promise(r => setTimeout(r, 2000));
      const getRes = await axios.get(`${judge0Url}/submissions/batch`, {
        params: { tokens, base64_encoded: 'false', fields: 'status,stdout,stderr,compile_output,time,memory' },
        headers: {
          'X-RapidAPI-Key': apiKey,
          'X-RapidAPI-Host': new URL(judge0Url).host
        }
      });
      
      finalResults = getRes.data.submissions;
      // status 1 = In Queue, 2 = Processing
      if (finalResults && finalResults.every(r => r.status && r.status.id > 2)) break;
      attempts++;
    }

    if (attempts >= maxAttempts) {
      return res.status(504).json({ error: 'Evaluation timed out.' });
    }

    res.status(200).json({ results: finalResults });
  } catch (error) {
    console.error("Evaluation Error:", error.response?.data || error.message);
    res.status(500).json({ error: 'Error during code evaluation.' });
  }
};

/**
 * SQL Evaluation via Supabase
 * 
 * How it works:
 * - Admin stores the **expected SQL query** in test_cases[].input
 * - Admin stores the **expected output** as a CSV/pipe string in test_cases[].output (optional, for fallback display)
 * - On submit: we run BOTH the student query AND the expected query via Supabase rpc
 * - We compare the result sets row-by-row (order-insensitive)
 * - Returns { results: [{ passed, studentRows, expectedRows }] }
 */
const evaluateSql = async (req, res) => {
  try {
    const { student_query, test_cases } = req.body;

    if (!student_query || !test_cases || test_cases.length === 0) {
      return res.status(400).json({ error: 'student_query and test_cases are required.' });
    }

    const results = [];

    for (const tc of test_cases) {
      const expectedQuery = tc.input; // Admin stores the expected SQL query here

      // Run student query
      const { data: studentRows, error: studentErr } = await supabase.rpc('execute_sql', {
        query_text: student_query
      });

      // Run expected query
      const { data: expectedRows, error: expectedErr } = await supabase.rpc('execute_sql', {
        query_text: expectedQuery
      });

      if (studentErr || expectedErr) {
        results.push({
          passed: false,
          error: studentErr?.message || expectedErr?.message,
          studentRows: [],
          expectedRows: []
        });
        continue;
      }

      // Normalize: sort both arrays by JSON string for order-insensitive comparison
      const normalize = (rows) =>
        (rows || []).map(r =>
          Object.fromEntries(
            Object.entries(r).map(([k, v]) => [k.toLowerCase(), String(v ?? '').trim()])
          )
        ).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));

      const normStudent = normalize(studentRows);
      const normExpected = normalize(expectedRows);

      const passed = JSON.stringify(normStudent) === JSON.stringify(normExpected);

      results.push({
        passed,
        studentRows: studentRows || [],
        expectedRows: expectedRows || [],
        // Mimic Judge0 status shape so frontend reuse works
        status: { id: passed ? 3 : 4, description: passed ? 'Accepted' : 'Wrong Answer' },
        stdout: JSON.stringify(studentRows)
      });
    }

    const passCount = results.filter(r => r.passed).length;
    const accuracy = Math.round((passCount / results.length) * 100);

    res.status(200).json({ results, passCount, totalCount: results.length, accuracy });
  } catch (error) {
    console.error('SQL Evaluation Error:', error.message);
    res.status(500).json({ error: 'SQL evaluation failed: ' + error.message });
  }
};

module.exports = {
  runCode,
  evaluateCode,
  evaluateSql
};
