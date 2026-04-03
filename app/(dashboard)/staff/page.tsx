import { createStaff, getStaffList, deleteStaff } from "./actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
	Dialog,
	DialogTrigger,
	DialogContent,
	DialogHeader,
	DialogTitle,
	DialogFooter,
	DialogClose,
} from "@/components/ui/dialog"
import {
	Table,
	TableHeader,
	TableBody,
	TableRow,
	TableHead,
	TableCell,
} from "@/components/ui/table"
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select"
import { PlusIcon, Trash2 } from "lucide-react"

export default async function StaffPage() {
	const listRes = await getStaffList()
	const staff = Array.isArray(listRes?.data) ? listRes.data : []

	return (
		<div className="p-6">
			<div className="flex items-center justify-between mb-6">
				<h1 className="text-2xl font-semibold">Staff</h1>

				<Dialog>
					<DialogTrigger asChild>
						<Button size="sm" variant="default">
							<PlusIcon className="size-4" />
							Add staff
						</Button>
					</DialogTrigger>
					<DialogContent>
						<DialogHeader>
							<DialogTitle>Add staff</DialogTitle>
						</DialogHeader>

						<form action={createStaff} className="space-y-4 mt-2">
							<div>
								<Label>Full name</Label>
								<Input name="full_name" />
							</div>

							<div>
								<Label>Email</Label>
								<Input name="email" type="email" />
							</div>

							<div>
								<Label>Password</Label>
								<Input name="password" type="password" />
							</div>

							<div>
								<Label>Role</Label>
								<Select name="role">
									<SelectTrigger className="w-full">
										<SelectValue placeholder="Select role" />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="staff">Staff</SelectItem>
										<SelectItem value="admin">Admin</SelectItem>
										<SelectItem value="super_admin">Super Admin</SelectItem>
									</SelectContent>
								</Select>
							</div>

							<DialogFooter>
								<DialogClose asChild>
									<Button variant="ghost">Cancel</Button>
								</DialogClose>
								<Button type="submit">Create</Button>
							</DialogFooter>
						</form>
					</DialogContent>
				</Dialog>
			</div>

			<div className="bg-background rounded-md shadow-sm">
				<Table>
					<TableHeader>
						<tr>
							<TableHead>Name</TableHead>
							<TableHead>Role</TableHead>
							<TableHead>Created</TableHead>
							<TableHead className="text-right">Actions</TableHead>
						</tr>
					</TableHeader>
					<TableBody>
						{staff.length === 0 && (
							<TableRow>
								<TableCell colSpan={4} className="text-center py-6 text-sm text-muted-foreground">
									No staff found.
								</TableCell>
							</TableRow>
						)}

						{staff.map((s: any) => (
							<TableRow key={s.id}>
								<TableCell>{s.full_name || s.id}</TableCell>
								<TableCell>{s.role}</TableCell>
								<TableCell>{new Date(s.created_at).toLocaleString()}</TableCell>
								<TableCell className="text-right">
									{s.role === "super_admin" ? (
										<Button size="sm" variant="outline" disabled>
											<Trash2 className="size-4 opacity-60" />
										</Button>
									) : (
										<form action={deleteStaff} className="inline">
											<input type="hidden" name="userId" value={s.id} />
											<Button size="sm" variant="destructive" type="submit">
												<Trash2 className="size-4" />
											</Button>
										</form>
									)}
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</div>
		</div>
	)
}
