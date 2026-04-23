import { createTemplate } from "@/app/actions";
import { TemplateForm } from "@/components/template-form";
import { redirect } from "next/navigation";

export default function NewTemplatePage() {

    async function handleCreate(formData: FormData) {
        "use server";
        const result = await createTemplate(formData);
        if (result.success) {
            redirect('/templates');
        }
        // Return the result object to match the expected type
        return result;
    }

    return (
        <div className="w-full">
            <header className="mb-8">
                <h1 className="text-3xl font-bold tracking-tight">Create New Template</h1>
                <p className="text-muted-foreground">Design a new reusable email template with a live preview.</p>
            </header>
            
            <TemplateForm 
                action={handleCreate}
                buttonText="Save Template"
            />
        </div>
    );
}