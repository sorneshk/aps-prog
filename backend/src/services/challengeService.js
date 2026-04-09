const supabase = require('../config/supabase');

const generateDailyChallenge = async (date) => {
  try {
    // We need 3 MCQs, 1 CODE question, and 1 SQL module
    let mcqIds = await getQuestions('MCQ', 3, date);
    let codeIds = await getQuestions('CODE', 1, date);
    let sqlIds = await getQuestions('SQL', 1, date);
    
    const allIds = [...mcqIds, ...codeIds, ...sqlIds];
    
    if (allIds.length === 0) {
      console.log('No questions found to generate daily challenge.');
      return null;
    }

    // Insert into daily_challenges
    const { data, error } = await supabase
      .from('daily_challenges')
      .upsert(
        { challenge_date: date, question_ids: allIds },
        { onConflict: 'challenge_date' }
      )
      .select()
      .single();

    if (error) throw error;
    
    // Once injected, we might want to reset manual_push so it's not reused every day.
    // However, if we do this, it permanently consumes it. Which is usually desired!
    if (allIds.length > 0) {
      await supabase
        .from('questions')
        .update({ manual_push: false })
        .in('id', allIds)
        .eq('manual_push', true);
    }
    
    return data;
  } catch (error) {
    console.error('Error generating daily challenge:', error);
    return null;
  }
};

const getQuestions = async (type, limit, date) => {
  let selectedIds = [];
  
  // Priority 1: manual_push = true
  const { data: manualData } = await supabase
    .from('questions')
    .select('id')
    .eq('type', type)
    .eq('manual_push', true)
    .limit(limit);
    
  if (manualData) {
    selectedIds.push(...manualData.map(q => q.id));
  }
  
  // Priority 2: scheduled_date = today
  if (selectedIds.length < limit) {
    const { data: scheduledData } = await supabase
      .from('questions')
      .select('id')
      .eq('type', type)
      .eq('scheduled_date', date)
      .limit(limit - selectedIds.length);
      
    if (scheduledData) {
      selectedIds.push(...scheduledData.map(q => q.id));
    }
  }
  
  // Priority 3: Random pool
  // PostgreSQL random is handled using a specific query. Since supabase RPC or random order might be complex without RPC,
  // we'll fetch a small pool of null scheduled IDs and shuffle in JS, or we can use random id.
  // We'll fetch 50 random IDs and pick the required amount.
  if (selectedIds.length < limit) {
    const { data: generalData } = await supabase
      .from('questions')
      .select('id')
      .eq('type', type)
      .is('scheduled_date', null)
      .eq('manual_push', false);
      
    if (generalData && generalData.length > 0) {
      const shuffled = generalData.sort(() => 0.5 - Math.random());
      const needed = limit - selectedIds.length;
      selectedIds.push(...shuffled.slice(0, needed).map(q => q.id));
    }
  }
  
  return selectedIds;
};

module.exports = {
  generateDailyChallenge
};
