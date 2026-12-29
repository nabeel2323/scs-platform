-- 0080: Actor-scoped metadata-only onboarding checkpoints (REG-010).
CREATE TABLE IF NOT EXISTS merchant_onboarding_checkpoints (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 actor_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 flow_type VARCHAR(16) NOT NULL CHECK (flow_type IN ('REGISTER','ONBOARD')),
 org_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
 stage VARCHAR(32) NOT NULL DEFAULT 'PROFILE',
 resource_ids JSONB NOT NULL DEFAULT '{}'::jsonb,
 operation_keys JSONB NOT NULL DEFAULT '{}'::jsonb,
 expires_at TIMESTAMPTZ NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 CONSTRAINT uq_merchant_onboarding_checkpoint_actor_flow UNIQUE(actor_id,flow_type)
);
CREATE INDEX IF NOT EXISTS idx_merchant_onboarding_checkpoint_expiry ON merchant_onboarding_checkpoints(expires_at);
