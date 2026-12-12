"use client"

import { useState, useEffect, useTransition } from "react";
import { SandboxedHtml } from "@/components/sandboxed-html"
import { Editor } from '@tinymce/tinymce-react';
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

type Template = { name: string; subject: string; body: string; } | null;
interface TemplateFormProps {
    action: (formData: FormData) => Promise<{ error?: string, success?: string }>;
    initialData?: Template;
    buttonText: string;
}

export function TemplateForm({ action, initialData, buttonText }: TemplateFormProps) {
    const [bodyHtml, setBodyHtml] = useState(initialData?.body || "");
    const [view, setView] = useState<'editor' | 'html'>('editor');
    const [isPending, startTransition] = useTransition();

    useEffect(() => {
        if (initialData?.body) {
            setBodyHtml(initialData.body);
        }
    }, [initialData]);

    const handleSubmit = async (formData: FormData) => {
        startTransition(async () => {
            await action(formData);
        });
    };

    return (
        <form action={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Left Column: Form Inputs */}
            <div className="space-y-6">
                <div className="space-y-2"><Label htmlFor="name">Template Name</Label><Input id="name" name="name" required defaultValue={initialData?.name} /></div>
                <div className="space-y-2"><Label htmlFor="subject">Email Subject</Label><Input id="subject" name="subject" required defaultValue={initialData?.subject} /></div>
                <div className="space-y-2">
                    <div className="flex justify-between items-center">
                        <Label>Email Body</Label>
                        <ToggleGroup type="single" value={view} onValueChange={(value: 'editor' | 'html') => value && setView(value)}>
                            <ToggleGroupItem value="editor">Editor</ToggleGroupItem>
                            <ToggleGroupItem value="html">{'<> HTML'}</ToggleGroupItem>
                        </ToggleGroup>
                    </div>

                    {view === 'editor' ? (
                        <Editor
                            apiKey={process.env.NEXT_PUBLIC_TINYMCE_API_KEY}
                            value={bodyHtml}
                            onEditorChange={(newValue) => setBodyHtml(newValue)}
                            init={{
                                height: 500,
                                menubar: false,
                                plugins: [
                                    'advlist', 'autolink', 'lists', 'link', 'image', 'charmap', 'preview',
                                    'anchor', 'searchreplace', 'visualblocks', 'code', 'fullscreen',
                                    'insertdatetime', 'media', 'table', 'code', 'help', 'wordcount'
                                ],
                                toolbar: 'undo redo | blocks | ' +
                                'bold italic forecolor | alignleft aligncenter ' +
                                'alignright alignjustify | bullist numlist outdent indent | ' +
                                'removeformat | image link | code | help',
                                content_style: 'body { font-family:Helvetica,Arial,sans-serif; font-size:14px }'
                            }}
                        />
                    ) : (
                        <Textarea 
                            value={bodyHtml} 
                            onChange={(e) => setBodyHtml(e.target.value)} 
                            className="min-h-[500px] font-mono" 
                        />
                    )}

                    {/* This hidden textarea ensures the form submission always has the correct body content */}
                    <textarea name="body" value={bodyHtml} readOnly className="hidden" />
                    <p className="text-xs text-muted-foreground">
                        Placeholders: `{"{{company_name}}"}`, `{"{{company_url}}"}`, `{"{{email}}"}`, `{"{{phone_number}}"}`. <br/>
                        **Important:** Use `{"{{unsubscribe_url}}"}` to place the unsubscribe link.
                    </p>
                </div>
                <Button type="submit" disabled={isPending}>
                    {isPending ? (
                        <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            {buttonText === "Update Template" ? "Updating..." : "Creating..."}
                        </>
                    ) : (
                        buttonText
                    )}
                </Button>
            </div>
            {/* Right Column: Live Preview */}
            <div className="space-y-2">
                <Label>Live Preview</Label>
                <Card className="h-full">
                    <CardContent className="p-0">
                         <div className="bg-gray-100 dark:bg-gray-900 p-8 flex justify-center min-h-[500px]">
                            <div className="bg-white p-6 w-full max-w-3xl shadow-lg rounded-md"><SandboxedHtml html={bodyHtml || "<p style='color:#6b7280'>Start typing to see a preview...</p>"} title="Template preview" minHeight={200} /></div>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </form>
    );
}