import { getTemplateById, updateTemplate } from "@/app/actions";
import { TemplateForm } from "@/components/template-form";
import { redirect } from "next/navigation";

export default async function EditTemplatePage({ params }: { params: Promise<{ id: string }> }) {
    // Fetch the existing template data
    const resolvedParams = await params;
    const template = await getTemplateById(resolvedParams.id);

    // Create an action that has the template ID pre-filled
    const updateAction = updateTemplate.bind(null, template.id);

    async function handleUpdate(formData: FormData) {
        "use server";
        const result = await updateAction(formData);
        if (result.success) {
            redirect('/templates');
        }
        // Return the result object to match the expected return type
        return result;
    }

    return (
        <div className="w-full">
            <header className="mb-8">
                <h1 className="text-3xl font-bold tracking-tight">Edit Template</h1>
                <p className="text-muted-foreground">Editing template: <span className="font-semibold">{template.name}</span></p>
            </header>
            
            <TemplateForm 
                action={handleUpdate}
                initialData={template} // Pass the fetched data to pre-fill the form
                buttonText="Update Template"
            />
        </div>
    );
}

