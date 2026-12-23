# Assinaturas Luxuriosa Digital — Asaas

## Escopo

- InfinitePay permanece no checkout da loja física e nas vendas avulsas já existentes.
- As assinaturas mensais e anuais da biblioteca Luxuriosa Digital usam o Asaas.
- O checkout de pagamento é hospedado pelo Asaas; a Luxuriosa não recebe nem armazena dados de cartão.
- O retorno do navegador não libera conteúdo. Somente os eventos de cobrança autenticados e confirmados pelo servidor renovam o período de acesso.

## Planos cadastrados

| Plano | Código interno | Valor | Recorrência |
|---|---|---:|---|
| Luxuriosa Digital Mensal | \`digital-mensal-2026\` | R$ 14,90 | Mensal |
| Luxuriosa Digital Anual | \`digital-anual-2026\` | R$ 119,00 | Anual |

Os dois produtos continuam inativos até a configuração e os testes do Asaas serem concluídos.

## Segredos do Supabase

Configure estes segredos no projeto \`Luxuriosa-central\`, nunca no navegador, GitHub ou conversa:

- \`ASAAS_API_KEY\`: chave de API do mesmo ambiente escolhido.
- \`ASAAS_WEBHOOK_AUTH_TOKEN\`: token aleatório forte, entre 32 e 255 caracteres, sem espaços.
- \`ASAAS_ENVIRONMENT\`: \`sandbox\` durante os testes; \`production\` somente na liberação.
- \`ASAAS_API_BASE_URL\`: opcional, usado apenas se precisar sobrescrever o endereço padrão do ambiente.
- \`ASAAS_CHECKOUT_BASE_URL\`: obrigatório em Sandbox, conforme o endereço oficial do checkout desse ambiente; em Produção o padrão é \`https://asaas.com/checkoutSession/show\`.

O Supabase já fornece \`SUPABASE_URL\` e \`SUPABASE_SERVICE_ROLE_KEY\) às Edge Functions. Não copiar esses valores para arquivos públicos.

## Edge Functions

- \`create-asaas-subscription-checkout\`: autenticada por JWT; cria o checkout recorrente.
- \`asaas-digital-subscription-webhook\`: recebe eventos do Asaas; autenticação pelo cabeçalho \`asaas-access-token\`.
- \`cancel-asaas-digital-subscription\`: autenticada por JWT; encerra a recorrência e mantém o acesso até o fim do período pago.

URL do webhook após o deploy:

\`https://byiykxfugvxuowueuxca.supabase.co/functions/v1/asaas-digital-subscription-webhook\`

## Webhook no painel Asaas

Crie um webhook dedicado à Luxuriosa Digital, com autenticação por token e o token igual a \`ASAAS_WEBHOOK_AUTH_TOKEN\`.

Selecione eventos:
- Checkout: \`CHECKOUT_CREATED\`, \`CHECKOUT_PAID\`, \`CHECKOUT_CANCELED\`, \`CHECKOUT_EXPIRED\`.
- Assinaturas: \`SUBSCRIPTION_CREATED\`, \`SUBSCRIPTION_UPDATED\`, \`SUBSCRIPTION_INACTIVATED\`, \`SUBSCRIPTION_DELETED\`.
- Cobranças: \`PAYMENT_CREATED\`, \`PAYMENT_CONFIRMED\`, \`PAYMENT_RECEIVED\`, \`PAYMENT_OVERDUE\`, \`PAYMENT_CREDIT_CARD_CAPTURE_REFUSED\`, \`PAYMENT_REFUNDED\`, \`PAYMENT_PARTIALLY_REFUNDED\`, \`PAYMENT_CHARGEBACK_REQUESTED\`, \`PAYMENT_RECEIVED_IN_CASH_UNDONE\`, \`PAYMENT_DELETED\`.

A integração usa o ID do evento para idempotência. Se uma cobrança for confirmada, consulta novamente o pagamento pela API do Asaas antes de conceder acesso.

## Liberação

1. Testar em Sandbox com uma assinatura mensal e uma anual.
2. Conferir eventos de checkout, criação da assinatura, confirmação, renovação, atraso, reembolso e cancelamento.
3. Conferir se o período no Supabase e o acesso ao verso das cartas refletem os eventos.
4. Só então configurar a chave de Produção, criar o webhook de Produção e ativar os dois produtos.

Não ativar os planos antes de completar a etapa de Produção.
