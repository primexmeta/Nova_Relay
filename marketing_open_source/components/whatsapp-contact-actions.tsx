"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { updateWhatsAppContact, deleteWhatsAppContact, unsubscribeWhatsAppContact, type WhatsAppContact } from "@/app/whatsapp-actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { 
  Dialog, 
  DialogContent, 
  DialogDescription, 
  DialogHeader, 
  DialogTitle, 
  DialogTrigger,
  DialogFooter 
} from "@/components/ui/dialog"
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger,
  DropdownMenuSeparator 
} from "@/components/ui/dropdown-menu"
import { MoreVertical, Pencil, Trash2, Loader2, UserX } from "lucide-react"
import { useRouter } from "next/navigation"

export function WhatsAppContactActions({ contact }: { contact: WhatsAppContact }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [isUnsubscribeDialogOpen, setIsUnsubscribeDialogOpen] = useState(false)

  function handleEdit(formData: FormData) {
    startTransition(async () => {
      const result = await updateWhatsAppContact(contact.id, formData)
      if (result.error) {
        toast.error(result.error)
      } else {
        toast.success(result.success)
        setIsEditDialogOpen(false)
        router.refresh()
      }
    })
  }

  function handleDelete() {
    startTransition(async () => {
      const result = await deleteWhatsAppContact(contact.id)
      if (result.error) {
        toast.error(result.error)
      } else {
        toast.success(result.success)
        setIsDeleteDialogOpen(false)
        router.refresh()
      }
    })
  }

  function handleUnsubscribe() {
    startTransition(async () => {
      const result = await unsubscribeWhatsAppContact(contact.id)
      if (result.error) {
        toast.error(result.error)
      } else {
        toast.success(result.success)
        setIsUnsubscribeDialogOpen(false)
        router.refresh()
      }
    })
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
            <MoreVertical className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => setIsEditDialogOpen(true)}>
            <Pencil className="mr-2 h-4 w-4" />
            Edit
          </DropdownMenuItem>
          {contact.subscription_status === 'subscribed' && (
            <DropdownMenuItem 
              onClick={() => setIsUnsubscribeDialogOpen(true)}
              className="text-orange-600 focus:text-orange-600"
            >
              <UserX className="mr-2 h-4 w-4" />
              Unsubscribe
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem 
            onClick={() => setIsDeleteDialogOpen(true)}
            className="text-red-600 focus:text-red-600"
          >
            <Trash2 className="mr-2 h-4 w-4" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Edit Contact</DialogTitle>
            <DialogDescription>
              Update contact information
            </DialogDescription>
          </DialogHeader>
          <form action={handleEdit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-phone">Phone Number</Label>
              <Input
                id="edit-phone"
                name="phone_number"
                type="tel"
                placeholder="+1234567890"
                defaultValue={contact.phone_number}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-name">Name</Label>
              <Input
                id="edit-name"
                name="name"
                placeholder="John Doe"
                defaultValue={contact.name || ''}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-company">Company Name</Label>
              <Input
                id="edit-company"
                name="company_name"
                placeholder="Acme Inc"
                defaultValue={contact.company_name || ''}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditDialogOpen(false)}
                disabled={isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Save Changes'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Delete Contact</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this contact? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-4">
            <div className="text-sm">
              <span className="font-medium">Phone:</span> {contact.phone_number}
            </div>
            {contact.name && (
              <div className="text-sm">
                <span className="font-medium">Name:</span> {contact.name}
              </div>
            )}
            {contact.company_name && (
              <div className="text-sm">
                <span className="font-medium">Company:</span> {contact.company_name}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsDeleteDialogOpen(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDelete}
              disabled={isPending}
            >
              {isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Deleting...
                </>
              ) : (
                'Delete Contact'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Unsubscribe Dialog */}
      <Dialog open={isUnsubscribeDialogOpen} onOpenChange={setIsUnsubscribeDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Unsubscribe Contact</DialogTitle>
            <DialogDescription>
              This will mark the contact as unsubscribed. They will not receive future campaigns.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-4">
            <div className="text-sm">
              <span className="font-medium">Phone:</span> {contact.phone_number}
            </div>
            {contact.name && (
              <div className="text-sm">
                <span className="font-medium">Name:</span> {contact.name}
              </div>
            )}
            {contact.company_name && (
              <div className="text-sm">
                <span className="font-medium">Company:</span> {contact.company_name}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsUnsubscribeDialogOpen(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleUnsubscribe}
              disabled={isPending}
              className="bg-orange-600 hover:bg-orange-700"
            >
              {isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Unsubscribing...
                </>
              ) : (
                <>
                  <UserX className="mr-2 h-4 w-4" />
                  Unsubscribe
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
