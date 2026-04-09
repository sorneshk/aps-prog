const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

async function test() {
  console.log('Testing Supabase connection...');
  console.log('URL:', supabaseUrl);
  try {
    const { data, error } = await supabase.from('questions').select('count', { count: 'exact', head: true });
    if (error) {
      console.error('Supabase Error:', error);
    } else {
      console.log('Connection Successful! Total questions:', data);
    }
  } catch (err) {
    console.error('Runtime Error:', err);
  }
}

test();
