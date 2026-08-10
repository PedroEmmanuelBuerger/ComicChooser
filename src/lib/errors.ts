const ERROR_MESSAGES: Record<string, string> = {
  NETWORK_ERROR: "Falha de conexão com o Grand Comics Database. Tente novamente.",
  TIMEOUT: "A consulta ao GCD demorou demais. Tente novamente.",
  NOT_FOUND: "Nenhum resultado encontrado no GCD.",
  RATE_LIMIT:
    "O Grand Comics Database limitou temporariamente as consultas. Aguarde um pouco e tente novamente.",
  INVALID_PAYLOAD: "Resposta inválida do GCD.",
  UNKNOWN: "Algo deu errado. Tente novamente.",
  NO_RECOMMENDATION: "Não encontramos uma recomendação com esses filtros.",
  EMPTY_RESULTS: "Não encontramos uma recomendação com esses filtros.",
  ALL_COMPLETED: "Você já marcou todos os títulos encontrados como lidos.",
  MISSING_PUBLISHER: "Editora sem vínculo com o Grand Comics Database.",
};


export function getFriendlyErrorMessage(
  code: string | null | undefined,
  fallback?: string,
): string {
  if (code) {
    const message = ERROR_MESSAGES[code];

    if (message) {
      return message;
    }
  }

  return fallback ?? "Algo deu errado.";
}
