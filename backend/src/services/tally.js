// Pure counting, no database. The base for percentages is how many people answered
// this question, not how many are connected.

const groupByQuestion = (answers) => Map.groupBy(answers, (answer) => answer.questionId);

export function tallyQuestion(question, answers) {
  const votes = answers.filter((answer) => answer.questionId === question.id);
  return {
    answered: votes.length,
    // Counting happens after the time is up, so the right answer may be told now.
    ...(question.type === 'correct' ? { correctId: question.correctId } : {}),
    options: question.options.map(({ id }) => {
      const count = votes.filter((vote) => vote.optionIds.includes(id)).length;
      return { id, count, percent: votes.length ? Math.round((count / votes.length) * 100) : 0 };
    }),
  };
}

/** Final summary with names. Only the owner of the game may receive it. */
export function overview(questions, answers, players) {
  const nameOf = new Map(players.map((player) => [String(player._id), player.name]));
  const byQuestion = groupByQuestion(answers);

  return questions.map((question) => {
    const votes = byQuestion.get(question.id) ?? [];
    const { answered, options, ...right } = tallyQuestion(question, votes);
    const { id, type, title, imageUrl } = question;
    return {
      question: { id, type, title, imageUrl, options: question.options.map((o) => ({ id: o.id, text: o.text })), ...right },
      answered,
      options: options.map((option) => ({
        ...option,
        names: votes.filter((vote) => vote.optionIds.includes(option.id))
          .map((vote) => nameOf.get(String(vote.playerId))).filter(Boolean),
      })),
    };
  });
}
