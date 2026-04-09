const { createClient } = require('@supabase/supabase-js');
const dotenv = require('dotenv');
dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Use Service Role Key for backend operations to bypass RLS when necessary (e.g. cron job)
const supabase = createClient(supabaseUrl, supabaseKey);

module.exports = supabase;
