const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

async function sync() {
  console.log('Injecting high-fidelity test questions...');
  
  const questions = [
    {
      title: "SQL Performance: Salary Delta",
      topic: "DBMS",
      content: "Find employees with salary higher than the average departmental salary.",
      difficulty: "Medium",
      type: "SQL",
      is_live: true,
      schema: [
        {
          table_name: "employees",
          columns: [
            { name: "id", type: "INT", keyType: "PK" },
            { name: "name", type: "VARCHAR", keyType: "NONE" },
            { name: "salary", type: "INT", keyType: "NONE" },
            { name: "dept_id", type: "INT", keyType: "FK" }
          ]
        }
      ],
      test_cases: [
        { input: "SELECT * FROM employees;", output: "id | name | salary | dept_id\n1 | Jane | 75000 | 1", hidden: false }
      ]
    },
    {
      title: "PwC Logical: Cipher Mismatch",
      topic: "PwC Logical",
      content: "Decode the sequence and find the odd one out.",
      difficulty: "Easy",
      type: "MCQ",
      is_live: false,
      options: ["Sequence A", "Sequence B", "Sequence C", "Sequence D"],
      test_cases: []
    }
  ];

  try {
    const { data, error } = await supabase.from('questions').upsert(questions, { onConflict: 'title' });
    if (error) {
      console.error('Supabase Error:', error);
      if (error.code === '42703') {
        console.error('CRITICAL: Column "is_live" or "schema" missing. Please run schema.sql in Supabase Dashboard.');
      }
    } else {
      console.log('Test questions injected/updated successfully!');
    }
  } catch (err) {
    console.error('Runtime Error:', err);
  }
}

sync();
