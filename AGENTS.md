# Regras Permanentes do Projeto — NovaesWeb CRM AI

## 1. Regra de Ouro: Preservação Total de WhatsApps Conectados e Dados de Clientes

Esta regra é **obrigatória e inegociável** em toda atualização, correção, melhoria ou deploy deste projeto:

1. **Nunca desconectar WhatsApps já conectados:**
   - Nenhuma atualização de código, melhoria visual, auditoria ou deploy pode desconectar, reiniciar sessão, chamar `logout`/`delete` na Evolution API ou derrubar um WhatsApp já conectado — seja no **Painel Master** ou no **Painel do Cliente**.
   - Reconexões momentâneas ou falhas temporárias de rede (`connecting`, `timeout`, erro HTTP 5xx) **nunca** devem marcar o canal como desconectado nem disparar limpeza/reset de conversas. Reset de sessão só pode ocorrer quando o usuário clicar explicitamente em **Desconectar** ou quando houver troca confirmada para um número diferente.

2. **Nunca modificar ou apagar dados reais de clientes existentes:**
   - É proibido alterar, sobrescrever, resetar ou apagar dados já existentes em produção (`crm_tenants`, `crm_channels`, `crm_contacts`, `crm_conversations`, `crm_messages`, `crm_tenant_settings`, planos, recargas, senhas, números de recuperação ou usuários) durante atualizações de código.
   - Atualizações devem atuar **exclusivamente** sobre o código/funcionalidade solicitada, preservando 100% do estado atual dos clientes e das conexões ativas.

3. **Zero efeito colateral em deploys:**
   - Deploy do `crm-ai-app` (Next.js) nunca deve reiniciar ou alterar o serviço `Evolution API` nem suas instâncias conectadas.
   - Antes de aplicar qualquer mudança em rotas de WhatsApp, banco de dados (migrations) ou autenticação, verificar explicitamente se existe qualquer risco de desconectar instâncias ativas ou alterar dados de clientes. Havendo qualquer risco, **parar e pedir confirmação explícita** antes de prosseguir.
