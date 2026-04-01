// "use server"

// import { createClient, SupabaseClient } from "@supabase/supabase-js"

// const createSupabaseAdminClient = (): SupabaseClient => createClient(
//     process.env.NEXT_PUBLIC_SUPABASE_URL!,
//     process.env.SUPABASE_SERVICE_ROLE_KEY!
// )

// type CampaignStats = {
//     total: number
//     sent: number
//     delivered: number
//     read: number
//     failed: number
//     pending: number
// }

// type InstagramCampaign = {
//     id: string
//     name: string | null
//     status: string | null
//     created_at: string
//     stats: CampaignStats
// }

// export async function getInstagramCampaignsWithStats(): Promise<InstagramCampaign[]> {
//     const supabase = createSupabaseAdminClient()
    
//     const { data: finalCampaigns, error } = await supabase
//         .from('instagram_campaigns')
//         .select('*')
//         .order('created_at', { ascending: false })
    
    // if (error) {
    //     console.error("Error fetching instagram campaigns:", error)
    //     return []
    // }
    
    // if (!finalCampaigns) return []
    
    // const campaignsWithStats = await Promise.all(
    //     finalCampaigns.map(async (campaign: any) => {
    //         const { data: logs } = await supabase
    //             .from('instagram_sending_log')
    //             .select('status, delivered_at, read_at')
    //             .eq('campaign_id', campaign.id)
            
            // const stats: CampaignStats = {
            //     total: logs?.length || 0,
            //     sent: logs?.filter(l => l.status === 'sent').length || 0,
            //     delivered: logs?.filter(l => l.delivered_at !== null).length || 0,
            //     read: logs?.filter(l => l.read_at !== null).length || 0,
            //     failed: logs?.filter(l => l.status === 'failed').length || 0,
            //     pending: logs?.filter(l => l.status === 'pending').length || 0,
            // }
            
    //         return { ...campaign, stats }
    //     })
    // )
    
//     return campaignsWithStats
// }