# Pagamentos da Luxuriosa Digital

## Estado do fluxo implantado

Este diretório documenta os três Edge Functions atualmente implantados no projeto Supabase `Luxuriosa-central`. As fontes desta pasta foram sincronizadas a partir das versões ativas em 25/12/2026 e passam a ser a referência versionada do código.

- `digital-payment-checkout`: recebe uma sessão Supabase autenticada, valida o produto ativo, aplica limite de tentativas, cria a compra pendente e solicita um link de pagamento à InfinitePay.
- `digital-infinitepay-webhook`: recebe eventos da InfinitePay e consulta `payment_check` antes de confirmar qualquer pagamento. A função de banco `confirm_digital_payment` faz a validação final e concede a permissão.
- `digital-payment-status`: consulta compras e permissões somente para a conta autenticada.

## Modelo de cobrança configurado no checkout

O endpoint cria links com `single_payment: true`. Portanto, cada pagamento é avulso. O banco registra os produtos com períodos de acesso de 30 dias (mensal) e 365 dias (anual), mas isso **não representa renovação automática**. A pessoa precisa comprar novamente ao fim do período.

Produtos cadastrados no banco em 25/12/2026:

| Código | Preço | Período | Estado |
|---|---:|---:|---|
| `digital-mensal-2026` | R$ 14,90 | 30 dias | Inativo |
| `digital-anual-2026` | R$ 119,00 | 365 dias | Inativo |

Os produtos permanecem inativos até a conclusão da experiência de compra, gestão de validade e tratamento de estornos.

## Interface de compra em desenvolvimento

A seção `#planos` oferece duas opções de acesso avulso, com pagamento único:
- R$ 14,90 por 30 dias (`digital-mensal-2026`);
- R$ 119,00 por 365 dias (`digital-anual-2026`).

A página consulta `digital-payment-status` para exibir o estado da permissão e da compra após o retorno da InfinitePay. O botão de checkout permanece desativado por padrão (`PURCHASES_ENABLED = false`) até aprovação comercial, correção do fluxo de estorno e ativação dos produtos no banco.


1. Ligar a página `/digital/` a `digital-payment-checkout` e consultar o retorno em `digital-payment-status`.
2. Exibir claramente que os pagamentos são avulsos e não têm renovação automática, caso esse modelo seja mantido.
3. Tratar estorno: hoje o webhook coloca a compra em revisão, mas não revoga automaticamente a permissão já concedida. Não ativar vendas antes de fechar esse procedimento.
4. Validar em instalação limpa e revisar antes de qualquer `db push` a reconstrução versionada do schema SQL (`20261222233500_create_digital_access_core.sql`), a migration de progresso e a migration de acesso administrativo. A migration de conteúdo não inclui os textos reservados das cartas; esses dados permanecem fora do repositório público.
5. Criar um processo administrativo auditável para reembolso, revogação e suporte, sem liberar conteúdo por simples retorno do navegador.

## Migrations e dados reservados

O repositório agora contém a estrutura base de produtos, compras e permissões, a estrutura de favoritos/progresso e a regra de prévia administrativa, em ordem cronológica antes da tabela de cartas. O schema foi reconstruído a partir do banco ativo e precisa passar pelo reset local antes de qualquer aplicação no projeto hospedado. Os corpos completos das 48 cartas não são inseridos nas migrations públicas: a tabela e a política de leitura são versionadas, mas o conteúdo reservado continua armazenado no Supabase.

## Segurança

- Nenhuma chave secreta é incluída no navegador ou neste repositório.
- Checkout e status fazem validação própria do token com `auth.getUser`; por isso a configuração local declara `verify_jwt = false` para essas funções.
- O webhook não confia apenas no conteúdo do evento: verifica a transação na API da InfinitePay antes de chamar `confirm_digital_payment`.
- `confirm_digital_payment` exige `service_role`, valida valor e referências da transação e é idempotente.

## Implantação

As configurações e fontes deste repositório devem ser revisadas junto com o projeto hospedado antes de qualquer deploy. A sincronização destas fontes para o GitHub não substitui testes de integração com credenciais de sandbox nem ativa os produtos no banco.
