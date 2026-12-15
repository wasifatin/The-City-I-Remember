// Supabase Edge Function: memory-media-url
// Generates short-lived signed URLs for approved public/anonymous memories
// without exposing the author's storage_path/user_id folder to visitors.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { memoryId } = await req.json();
    if (!memoryId) {
      return new Response(JSON.stringify({ error: 'memoryId required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { data: mediaRow } = await adminClient
      .from('media')
      .select('storage_path, memories!inner(status, privacy)')
      .eq('memory_id', memoryId)
      .not('storage_path', 'is', null)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    const mem = mediaRow?.memories as { status?: string; privacy?: string } | undefined;
    if (!mediaRow?.storage_path || mem?.status !== 'approved' || mem?.privacy === 'private') {
      return new Response(JSON.stringify({ signedUrl: null }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: signed } = await adminClient.storage
      .from('memory-media')
      .createSignedUrl(mediaRow.storage_path, 3600);

    return new Response(JSON.stringify({ signedUrl: signed?.signedUrl ?? null }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
