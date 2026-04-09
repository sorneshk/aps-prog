const supabase = require('../config/supabase');
const { generateDailyChallenge } = require('../services/challengeService');

const getDailyChallenge = async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    
    let { data: challenge, error } = await supabase
      .from('daily_challenges')
      .select('*')
      .eq('challenge_date', today)
      .single();
      
    if (!challenge) {
      // If run manually or cron failed, generate it on-demand for the first user
      challenge = await generateDailyChallenge(today);
    }
    
    if (!challenge) {
      return res.status(404).json({ error: 'No challenge available for today.' });
    }

    // Fetch the actual questions
    const { data: questions } = await supabase
      .from('questions')
      .select('id, title, content, topic, difficulty, type, options, test_cases')
      .in('id', challenge.question_ids);

    // Don't send hidden test cases or answers in options.
    // Assuming options object doesn't contain answers, it's safe.
    // For test cases, we map out hidden ones unless we want the frontend to see them.
    const sanitizedQuestions = questions.map(q => {
      if (q.type === 'CODE' && q.test_cases) {
        q.test_cases = q.test_cases.filter(tc => !tc.hidden);
      }
      return q;
    });

    res.status(200).json({ challenge_id: challenge.id, date: challenge.challenge_date, questions: sanitizedQuestions });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const createQuestion = async (req, res) => {
  try {
    const { title, content, topic, difficulty, type, options, test_cases } = req.body;
    
    // Insert into Supabase
    const { data, error } = await supabase
      .from('questions')
      .insert([{ 
        title, 
        content, 
        topic, 
        difficulty, 
        type, 
        options, 
        test_cases,
        schema: req.body.schema, // New SQL field
        is_live: req.body.is_live || false, 
        manual_push: true
      }])
      .select();

    if (error) throw error;
    res.status(200).json({ message: 'Question forged successfully!', data: data[0] });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const adminOverride = async (req, res) => {
  try {
    const { question_ids } = req.body;
    // Set manual_push to true for these ids
    const { error } = await supabase
      .from('questions')
      .update({ manual_push: true })
      .in('id', question_ids);
      
    if (error) throw error;
    
    res.status(200).json({ message: 'Questions set for admin override.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const getLiveQuestion = async (req, res) => {
  try {
    const { data: queue, error } = await supabase
      .from('questions')
      .select('id, title, content, topic, difficulty, type, options, test_cases, schema')
      .eq('is_live', true)
      .limit(1);

    if (error) {
      console.warn('Supabase Schema Warning (Handled):', error.message);
      return res.status(200).json({ active: false, question: null, warning: 'Schema mismatch detected. High-fidelity columns may be missing.' });
    }

    if (!queue || queue.length === 0) {
      return res.status(200).json({ active: false, question: null });
    }

    const liveQ = { ...queue[0] };
    
    // Scrub hidden test cases safely
    if (Array.isArray(liveQ.test_cases)) {
      liveQ.test_cases = liveQ.test_cases.filter(tc => !tc.hidden);
    }

    res.status(200).json({ active: true, question: liveQ });
  } catch (error) {
    res.status(200).json({ active: false, error: 'Logic node standby: ' + error.message });
  }
};

const toggleLive = async (req, res) => {
  try {
    const { question_id } = req.body;
    
    // Turn off all currently live questions
    const { error: resetError } = await supabase
      .from('questions')
      .update({ is_live: false })
      .eq('is_live', true);

    if (resetError) throw resetError;

    // If making a specific question live
    if (question_id) {
      const { error: setActiveError } = await supabase
        .from('questions')
        .update({ is_live: true })
        .eq('id', question_id);

      if (setActiveError) throw setActiveError;
    }

    res.status(200).json({ message: question_id ? `Question ${question_id} is now LIVE.` : 'All questions deactivated.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const generateToday = async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const challenge = await generateDailyChallenge(today);
    res.status(200).json({ message: 'Challenge generated successfully.', challenge });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const submitChallenge = async (req, res) => {
  try {
    const { user_id, challenge_id, question_type, score, accuracy } = req.body;
    
    // Insert submission
    const { error: subError } = await supabase
      .from('submissions')
      .upsert([{ user_id, challenge_id, score, accuracy }], { onConflict: 'user_id,challenge_id' });
      
    if (subError) throw subError;
    
    const { data: profile } = await supabase
      .from('profiles')
      .select('streak, total_points, aptitude_score, coding_score, sql_score')
      .eq('id', user_id)
      .single();
      
    // Determine which category score to update
    const updates = { 
      total_points: profile.total_points + score,
      streak: profile.streak + 1 
    };

    if (question_type === 'MCQ') updates.aptitude_score = (profile.aptitude_score || 0) + score;
    else if (question_type === 'CODE') updates.coding_score = (profile.coding_score || 0) + score;
    else if (question_type === 'SQL') updates.sql_score = (profile.sql_score || 0) + score;
      
    await supabase
      .from('profiles')
      .update(updates)
      .eq('id', user_id);
      
    res.status(200).json({ message: 'Logic verified. Profile updated.', points: score });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

module.exports = {
  getDailyChallenge,
  getLiveQuestion,
  toggleLive,
  adminOverride,
  generateToday,
  submitChallenge,
  createQuestion
};
